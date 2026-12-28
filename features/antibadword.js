import { getGroupSettings, addWarn, resetWarn, getWarnLimit, getBadWords, getSudoUsers } from '../database/config.js';
import { senderIdentity, participantIdentity, matchesIdentity, isAdminIdentity, identityMatchesList, enrichIdentity } from '../lib/targetResolver.js';

const DEV_NUMBER = '254114885159';
const _botIdentity = (client) => participantIdentity({ id: client.user?.id || '', lid: client.user?.lid || '', username: client.user?.username || '' });
const _label = (identity) => identity.username ? '@' + identity.username : (identity.pn ? '@' + identity.pn : '@user');
const _isDev = (identity) => identity.pn === DEV_NUMBER || identity.username === 'xhclinton';
const _isExempt = (client, participants, identity, sudoUsers, meta) => {
    const ownerNum = (process.env.OWNER_NUMBER || '').replace(/\D/g, '').slice(-12);
    return _isDev(identity) || matchesIdentity(identity, _botIdentity(client)) || identityMatchesList(sudoUsers || [], identity) || isAdminIdentity(participants, identity) || !!(meta?.owner && matchesIdentity(identity, participantIdentity(meta.owner))) || !!(ownerNum && identity.pn && identity.pn.slice(-12) === ownerNum);
};
const fmt = (msg) => `╭─❏ 「 ANTIBADWORD 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
const DEFAULT_BAD_WORDS = [
    'fuck', 'fucking', 'fucker', 'motherfucker', 'asshole', 'bitch', 'bastard',
    'dick', 'pussy', 'cunt', 'nigger', 'nigga', 'whore', 'slut', 'faggot', 'retard'
];

function containsBadWord(text, words) {
    const lower = (text || '').toLowerCase();
    for (const w of words) {
        if (!w) continue;
        const re = new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (re.test(lower)) return w;
    }
    return null;
}

export default async (client, m) => {
    try {
        if (!m || !m.chat || !m.chat.endsWith('@g.us')) return;
        if (m.key?.fromMe) return;
        if (_isDev(senderIdentity(m))) return;

        const groupSettings = await getGroupSettings(m.chat);
        const mode = (groupSettings.antibadword || 'off').toLowerCase();
        if (mode === 'off') return;

        const msg = m.message || {};
        const text = m.text || msg.conversation || msg.extendedTextMessage?.text ||
            msg.imageMessage?.caption || msg.videoMessage?.caption ||
            msg.documentMessage?.caption || '';
        if (!text) return;

        const customWords = await getBadWords(m.chat);
        const words = [...DEFAULT_BAD_WORDS, ...customWords];
        const matched = containsBadWord(text, words);
        if (!matched) return;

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
                text: fmt(`${label} used a bad word.\nMake me admin so I can actually do something about it. 😤`),
                mentions: [mentionJid] });
            return;
        }

        try {
            await client.sendMessage(m.chat, {
                delete: {
                    remoteJid: m.chat,
                    fromMe: false,
                    id: m.key.id,
                    participant: m.key.participant || identity.participantJid || mentionJid
                }
            });
        } catch {}

        if (mode === 'delete') {
            return;
        }

        if (mode === 'kick') {
            try {
                await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove');
                await client.sendMessage(m.chat, {
                    text: fmt(`🚨 ${label} KICKED!\n│ Reason: 🤬 Bad language\n│ Kick mode — zero tolerance. 😈`),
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
                text: fmt(`🚨 ${label} KICKED!\n│ Reason: 🤬 Bad language\n│ Warns: ${newCount}/${MAX_WARNS}\n│ That's it. Get out. 😈\n│ Warn count wiped clean.`),
                mentions: [mentionJid]
            });
            return;
        }

        await client.sendMessage(m.chat, {
            text: fmt(`⚠️ ${label}, warned!\n│ Reason: 🤬 Bad language\n│ Message deleted.\n│ Warns: ${newCount}/${MAX_WARNS}\n│ ${remaining} more and you're GONE. 😈`),
            mentions: [mentionJid]
        });
    } catch (err) {
        console.error('[ANTIBADWORD] Error:', err.message);
    }
};
