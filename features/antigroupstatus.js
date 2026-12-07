import { getGroupSettings, addWarn, resetWarn, getWarnLimit } from '../database/config.js';
import { resolveTargetJid, resolveSenderJid } from '../lib/lidResolver.js';
import { recordGroupStatus, pickMediaFields } from '../lib/groupStatusStore.js';

const DEV_NUMBER = '254114885159';

const _num = (jid) => (jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');

const _idsOf = (p) => {
    const ids = new Set();
    for (const v of [p?.phoneNumber, p?.phone_number, p?.pn, p?.id, p?.jid, p?.lid]) {
        const n = _num(v);
        if (n) ids.add(n);
    }
    return ids;
};

const isDevJid = (jid) => _num(jid) === DEV_NUMBER;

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
            recordGroupStatus(m.chat, {
                id: m.key?.id,
                participant: m.key?.participant || m.sender || '',
                fromMe: !!m.key?.fromMe,
                ts: (m.messageTimestamp ? Number(m.messageTimestamp) * 1000 : Date.now()),
                type: _media.type,
                media: _media.media,
                text: _media.text,
                sender: _num(m.key?.participant || m.sender || '')
            });
        }
        if (m.key?.fromMe) return;
        if (Owner) return;
        if (isDevJid(m.sender)) return;

        const groupSettings = await getGroupSettings(m.chat);
        const mode = (groupSettings.antigroupstatus || 'off').toLowerCase();
        if (mode === 'off') return;

        if (!isGroupStatusMessage(m.message)) return;

        const groupMetadata = await client.groupMetadata(m.chat);
        const participants = groupMetadata.participants || [];

        let sender = await resolveSenderJid(m.sender, m.chat, client, m.key).catch(() => null);
        if (!sender || String(sender).endsWith('@lid')) {
            sender = resolveTargetJid(m.sender, participants) || sender || m.sender;
        }
        if (!sender) return;

        const senderIds = new Set([m.sender, m.key?.participant, m.key?.participantAlt, sender].map(_num).filter(Boolean));
        const botIds = new Set([client.user?.id, client.user?.lid].map(_num).filter(Boolean));
        const _isAdminP = (p) => p.admin === 'admin' || p.admin === 'superadmin';
        const isAdmin = participants.some(p => _isAdminP(p) && [..._idsOf(p)].some(n => senderIds.has(n)));
        const isBotAdmin = participants.some(p => _isAdminP(p) && [..._idsOf(p)].some(n => botIds.has(n)));

        if (isAdmin) return;

        const username = _num(sender) || sender.split('@')[0];

        if (!isBotAdmin) {
            await client.sendMessage(m.chat, {
                text: fmt(`@${username} posted a group status.\nMake me admin so I can actually do something about it. 😤`),
                mentions: [sender] });
            return;
        }

        let deleted = false;
        if (typeof client.deleteGroupStatus === 'function') {
            try {
                await client.deleteGroupStatus(m.chat, {
                    id: m.key.id,
                    participant: m.key.participant || m.sender,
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
                        participant: m.key.participant || m.sender
                    }
                });
            } catch (e) {
                console.error('[ANTIGROUPSTATUS] status delete failed:', e?.message || e);
            }
        }

        if (mode === 'delete' || mode === 'on') {
            await client.sendMessage(m.chat, {
                text: fmt(`🚫 @${username}, group status posts are not allowed here.\n│ Message deleted.`),
                mentions: [sender]
            });
            return;
        }

        if (mode === 'kick') {
            try {
                await client.groupParticipantsUpdate(m.chat, [sender], 'remove');
                await client.sendMessage(m.chat, {
                    text: fmt(`🚨 @${username} KICKED!\n│ Reason: group status posts are not allowed here\n│ Kick mode — admins only. 😈`),
                    mentions: [sender]
                });
            } catch {}
            return;
        }

        const MAX_WARNS = await getWarnLimit(m.chat);
        const newCount = await addWarn(m.chat, username);
        const remaining = MAX_WARNS - newCount;

        if (newCount >= MAX_WARNS) {
            await resetWarn(m.chat, username);
            try { await client.groupParticipantsUpdate(m.chat, [sender], 'remove'); } catch {}
            await client.sendMessage(m.chat, {
                text: fmt(`🚨 @${username} KICKED!\n│ Reason: group status posts are not allowed here\n│ Warns: ${newCount}/${MAX_WARNS}\n│ That's it. Get out. 😈\n│ Warn count wiped clean.`),
                mentions: [sender]
            });
            return;
        }

        await client.sendMessage(m.chat, {
            text: fmt(`⚠️ @${username}, warned!\n│ Reason: group status posts are not allowed here\n│ Message deleted.\n│ Warns: ${newCount}/${MAX_WARNS}\n│ ${remaining} more and you're GONE. 😈`),
            mentions: [sender]
        });
    } catch (err) {
        console.error('[ANTIGROUPSTATUS] Error:', err.message);
    }
};
