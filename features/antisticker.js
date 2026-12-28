import { getGroupSettings, addWarn, resetWarn, getWarnLimit, getSudoUsers } from '../database/config.js';
import { senderIdentity, participantIdentity, matchesIdentity, isAdminIdentity, identityMatchesList, enrichIdentity } from '../lib/targetResolver.js';

const DEV_NUMBER = '254114885159';
const _botIdentity = (client) => participantIdentity({ id: client.user?.id || '', lid: client.user?.lid || '', username: client.user?.username || '' });
const _label = (identity) => identity.username ? '@' + identity.username : (identity.pn ? '@' + identity.pn : '@user');
const _isDev = (identity) => identity.pn === DEV_NUMBER || identity.username === 'xhclinton';
const _isExempt = (client, participants, identity, sudoUsers, meta) => {
    const ownerNum = (process.env.OWNER_NUMBER || '').replace(/\D/g, '').slice(-12);
    return _isDev(identity) || matchesIdentity(identity, _botIdentity(client)) || identityMatchesList(sudoUsers || [], identity) || isAdminIdentity(participants, identity) || !!(meta?.owner && matchesIdentity(identity, participantIdentity(meta.owner))) || !!(ownerNum && identity.pn && identity.pn.slice(-12) === ownerNum);
};
const fmt = (msg) => `╭─❏ 「 ANTISTICKER 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

export default async (client, m) => {
    try {
        if (!m || !m.chat || !m.chat.endsWith('@g.us')) return;
        if (m.key?.fromMe) return;
        if (_isDev(senderIdentity(m))) return;

        const msg = m.message || {};
        const isSticker = m.mtype === 'stickerMessage' || !!msg.stickerMessage;
        if (!isSticker) return;

        const gs = await getGroupSettings(m.chat);
        const mode = gs?.antisticker || 'off';
        if (mode === 'off') return;

        const meta = await client.groupMetadata(m.chat);
        const participants = meta.participants || [];
        const identity = senderIdentity(m, participants);
        if (!identity.participantJid && !identity.mentionJid) return;
        const sudoUsers = await getSudoUsers().catch(() => []);
        if (_isExempt(client, participants, identity, sudoUsers, meta)) return;
        await enrichIdentity(client, identity, { participants, probePn: false }).catch(() => identity);
        if (_isExempt(client, participants, identity, sudoUsers, meta)) return;

        const label = _label(identity);
        const mentionJid = identity.mentionJid || m.key.participant || m.sender;
        const kickJid = identity.participantJid || mentionJid;
        const warnKey = identity.storeKey || kickJid.split('@')[0].split(':')[0];
        const isBotAdmin = isAdminIdentity(participants, _botIdentity(client));

        if (!isBotAdmin) {
            return client.sendMessage(m.chat, {
                text: fmt(`${label} sent a sticker.\nMake me admin to enforce anti-sticker. 😤`),
                mentions: [mentionJid]
            });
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
        } catch (delErr) {}

        if (mode === 'delete' || mode === 'on') {
            return client.sendMessage(m.chat, {
                text: fmt(`🚫 ${label}, stickers are not allowed here.\n│ Sticker deleted.`),
                mentions: [mentionJid]
            });
        }

        if (mode === 'kick') {
            try { await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove'); } catch (kErr) {}
            return client.sendMessage(m.chat, {
                text: fmt(`🚨 ${label} KICKED!\n│ Reason: stickers are not allowed here.\n│ Stickers are banned here! 😈`),
                mentions: [mentionJid]
            });
        }

        const MAX_WARNS = await getWarnLimit(m.chat);
        const count = await addWarn(m.chat, warnKey);
        const remaining = MAX_WARNS - count;

        if (count >= MAX_WARNS) {
            await resetWarn(m.chat, warnKey);
            try { await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove'); } catch (kErr) {}
            return client.sendMessage(m.chat, {
                text: fmt(`🚨 ${label} KICKED!\n│ Reason: stickers are not allowed here\n│ Warns: ${count}/${MAX_WARNS} — DONE. 😈`),
                mentions: [mentionJid]
            });
        }
        return client.sendMessage(m.chat, {
            text: fmt(`⚠️ ${label}, warned!\n│ Reason: stickers are not allowed here\n│ Sticker deleted.\n│ Warns: ${count}/${MAX_WARNS}\n│ ${remaining} more and you're out. 😈`),
            mentions: [mentionJid]
        });
    } catch (e) {}
};
