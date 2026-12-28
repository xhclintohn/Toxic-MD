import { getGroupSettings, addWarn, resetWarn, getWarnLimit, getSudoUsers } from '../database/config.js';
import { recordGroupStatus, pickMediaFields } from '../lib/groupStatusStore.js';
import { senderIdentity, participantIdentity, matchesIdentity, isAdminIdentity, identityMatchesList, enrichIdentity } from '../lib/targetResolver.js';

const DEV_NUMBER = '254114885159';
const _botIdentity = (client) => participantIdentity({ id: client.user?.id || '', lid: client.user?.lid || '', username: client.user?.username || '' });
const _label = (identity) => identity.username ? '@' + identity.username : (identity.pn ? '@' + identity.pn : '@user');
const _isDev = (identity) => identity.pn === DEV_NUMBER || identity.username === 'xhclinton';
const _isExempt = (client, participants, identity, sudoUsers, meta) => {
    const ownerNum = (process.env.OWNER_NUMBER || '').replace(/\D/g, '').slice(-12);
    return _isDev(identity) || matchesIdentity(identity, _botIdentity(client)) || identityMatchesList(sudoUsers || [], identity) || isAdminIdentity(participants, identity) || !!(meta?.owner && matchesIdentity(identity, participantIdentity(meta.owner))) || !!(ownerNum && identity.pn && identity.pn.slice(-12) === ownerNum);
};
const fmt = (msg) => `╭─❏ 「 ANTIGROUPSTATUS 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

const WRAPPERS = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'deviceSentMessage', 'documentWithCaptionMessage'];
const CONTENT_KEYS = ['extendedTextMessage', 'imageMessage', 'videoMessage', 'documentMessage', 'audioMessage', 'stickerMessage'];
const GROUP_STATUS_WRAPPERS = ['groupStatusMessageV2', 'groupStatusMessage'];
const NON_STATUS_CONTENT = ['reactionMessage', 'protocolMessage', 'pollUpdateMessage', 'eventResponseMessage'];

function _innermostContent(msg) {
    let cur = msg;
    for (let i = 0; i < 8 && cur && typeof cur === 'object'; i++) {
        let inner = null;
        for (const w of [...WRAPPERS, ...GROUP_STATUS_WRAPPERS]) {
            if (cur[w]?.message) { inner = cur[w].message; break; }
        }
        if (!inner) break;
        cur = inner;
    }
    return cur;
}

function _unwrapLayers(msg) {
    const layers = [];
    let cur = msg;
    for (let i = 0; i < 6 && cur && typeof cur === 'object'; i++) {
        layers.push(cur);
        let inner = null;
        for (const w of WRAPPERS) {
            if (cur[w]?.message) { inner = cur[w].message; break; }
        }
        if (!inner) break;
        cur = inner;
    }
    return layers;
}

function _hasGroupStatusMarker(content) {
    if (!content || typeof content !== 'object') return false;
    if (content.contextInfo?.isGroupStatus === true) return true;
    for (const k of CONTENT_KEYS) {
        if (content[k]?.contextInfo?.isGroupStatus === true) return true;
    }
    return false;
}

const MEDIA_KEYS = ['imageMessage', 'videoMessage', 'documentMessage', 'audioMessage', 'stickerMessage'];

function _extractStatusMedia(msg) {
    const inner = _innermostContent(msg);
    if (!inner || typeof inner !== 'object') return { type: '', media: null, text: '' };
    for (const k of MEDIA_KEYS) {
        if (inner[k]) {
            return {
                type: k.replace('Message', '').toLowerCase(),
                media: pickMediaFields(inner[k]),
                text: inner[k].caption || ''
            };
        }
    }
    if (inner.extendedTextMessage?.text) return { type: 'text', media: null, text: inner.extendedTextMessage.text };
    if (inner.conversation) return { type: 'text', media: null, text: inner.conversation };
    return { type: '', media: null, text: '' };
}

export function isGroupStatusMessage(msg) {
    if (!msg || typeof msg !== 'object') return false;
    const inner = _innermostContent(msg);
    if (inner && NON_STATUS_CONTENT.some((k) => inner[k])) return false;
    for (const layer of _unwrapLayers(msg)) {
        if (layer.groupStatusMessageV2 || layer.groupStatusMessage) return true;
        if (_hasGroupStatusMarker(layer)) return true;
    }
    return false;
}

export default async (client, m, Owner = false) => {
    try {
        if (!m || !m.chat || !m.chat.endsWith('@g.us')) return;
        if (isGroupStatusMessage(m.message)) {
            const _media = _extractStatusMedia(m.message);
            const _poster = senderIdentity(m);
            recordGroupStatus(m.chat, {
                id: m.key?.id,
                participant: m.key?.participant || _poster.mentionJid || '',
                fromMe: !!m.key?.fromMe,
                ts: (m.messageTimestamp ? Number(m.messageTimestamp) * 1000 : Date.now()),
                type: _media.type,
                media: _media.media,
                text: _media.text,
                sender: _poster.username ? '@' + _poster.username : (_poster.pn || '')
            });
        }
        if (m.key?.fromMe) return;
        if (Owner) return;
        if (_isDev(senderIdentity(m))) return;

        const groupSettings = await getGroupSettings(m.chat);
        const mode = (groupSettings.antigroupstatus || 'off').toLowerCase();
        if (mode === 'off') return;

        if (!isGroupStatusMessage(m.message)) return;

        const groupMetadata = await client.groupMetadata(m.chat);
        const participants = groupMetadata.participants || [];
        const identity = senderIdentity(m, participants);
        if (!identity.participantJid && !identity.mentionJid) return;
        const sudoUsers = await getSudoUsers().catch(() => []);
        if (_isExempt(client, participants, identity, sudoUsers, groupMetadata)) return;
        await enrichIdentity(client, identity, { participants, probePn: false }).catch(() => identity);
        if (_isExempt(client, participants, identity, sudoUsers, groupMetadata)) return;

        const label = _label(identity);
        const mentionJid = identity.mentionJid || m.key.participant || m.sender;
        const kickJid = identity.participantJid || mentionJid;
        const warnKey = identity.storeKey || kickJid.split('@')[0].split(':')[0];
        const isBotAdmin = isAdminIdentity(participants, _botIdentity(client));

        if (!isBotAdmin) {
            await client.sendMessage(m.chat, {
                text: fmt(`${label} posted a group status.\nMake me admin so I can actually do something about it. 😤`),
                mentions: [mentionJid] });
            return;
        }

        let deleted = false;
        if (typeof client.deleteGroupStatus === 'function') {
            try {
                await client.deleteGroupStatus(m.chat, {
                    id: m.key.id,
                    participant: m.key.participant || identity.participantJid || mentionJid,
                    fromMe: false
                });
                deleted = true;
            } catch (e) {
                console.error('[ANTIGROUPSTATUS] deleteGroupStatus failed, trying fallback:', e?.message || e);
            }
        }
        if (!deleted) {
            try {
                await client.sendMessage(m.chat, {
                    delete: {
                        remoteJid: m.chat,
                        fromMe: false,
                        id: m.key.id,
                        participant: m.key.participant || identity.participantJid || mentionJid
                    }
                });
            } catch (e) {
                console.error('[ANTIGROUPSTATUS] status delete failed:', e?.message || e);
            }
        }

        if (mode === 'delete' || mode === 'on') {
            await client.sendMessage(m.chat, {
                text: fmt(`🚫 ${label}, group status posts are not allowed here.\n│ Message deleted.`),
                mentions: [mentionJid]
            });
            return;
        }

        if (mode === 'kick') {
            try {
                await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove');
                await client.sendMessage(m.chat, {
                    text: fmt(`🚨 ${label} KICKED!\n│ Reason: group status posts are not allowed here\n│ Kick mode — admins only. 😈`),
                    mentions: [mentionJid]
                });
            } catch {}
            return;
        }

        const MAX_WARNS = await getWarnLimit(m.chat);
        const newCount = await addWarn(m.chat, warnKey);
        const remaining = MAX_WARNS - newCount;

        if (newCount >= MAX_WARNS) {
            await resetWarn(m.chat, warnKey);
            try { await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove'); } catch {}
            await client.sendMessage(m.chat, {
                text: fmt(`🚨 ${label} KICKED!\n│ Reason: group status posts are not allowed here\n│ Warns: ${newCount}/${MAX_WARNS}\n│ That's it. Get out. 😈\n│ Warn count wiped clean.`),
                mentions: [mentionJid]
            });
            return;
        }

        await client.sendMessage(m.chat, {
            text: fmt(`⚠️ ${label}, warned!\n│ Reason: group status posts are not allowed here\n│ Message deleted.\n│ Warns: ${newCount}/${MAX_WARNS}\n│ ${remaining} more and you're GONE. 😈`),
            mentions: [mentionJid]
        });
    } catch (err) {
        console.error('[ANTIGROUPSTATUS] Error:', err.message);
    }
};
