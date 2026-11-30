import { getGroupSettings, addWarn, resetWarn, getWarnLimit } from '../database/config.js';
import { resolveTargetJid } from '../lib/lidResolver.js';

const DEV_NUMBER = '254114885159';
const _num = (jid) => (jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const _idSet = (p) => {
    const ids = new Set();
    for (const v of [p.phoneNumber, p.phone_number, p.pn, p.id, p.jid, p.lid]) {
        const n = _num(v || '');
        if (n) ids.add(n);
    }
    return ids;
};

const fmt = (msg) => `╭─❏ 「 ANTISTICKER 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

export default async (client, m) => {
    try {
        if (!m || !m.chat || !m.chat.endsWith('@g.us')) return;
        if (m.key?.fromMe) return;
        if (_num(m.sender) === DEV_NUMBER) return;

        const msg = m.message || {};
        const isSticker = m.mtype === 'stickerMessage' || !!msg.stickerMessage;

        if (!isSticker) return;

        const gs = await getGroupSettings(m.chat);
        const mode = gs?.antisticker || 'off';
        if (mode === 'off') return;

        const meta = await client.groupMetadata(m.chat);
        const sender = resolveTargetJid(m.sender, meta.participants) || m.sender;

        const sNum = _num(sender);
        const botRaw = client.decodeJid ? client.decodeJid(client.user.id) : (client.user?.id || '');
        const botNum = _num(botRaw);

        const senderIds = new Set([sNum, _num(m.sender), _num(m.key?.participant), _num(m.key?.participantAlt)].filter(Boolean));
        const botIds = new Set([botNum, _num(client.user?.lid)].filter(Boolean));
        const isAdmin = meta.participants.some(p => {
            if (p.admin !== 'admin' && p.admin !== 'superadmin') return false;
            const ids = _idSet(p);
            return [...senderIds].some(n => ids.has(n));
        });
        const isBotAdmin = meta.participants.some(p => {
            if (p.admin !== 'admin' && p.admin !== 'superadmin') return false;
            const ids = _idSet(p);
            return [...botIds].some(n => ids.has(n));
        });

        if (isAdmin) return;
        if (!isBotAdmin) {
            return client.sendMessage(m.chat, {
                text: fmt(`@${sNum} sent a sticker.\nMake me admin to enforce anti-sticker. 😤`),
                mentions: [sender]
            });
        }

        const deleteKey = {
            remoteJid: m.chat,
            fromMe: false,
            id: m.key.id,
            participant: m.participant || m.sender
        };

        try {
            await client.sendMessage(m.chat, { delete: deleteKey });
        } catch (delErr) {}

        if (mode === 'delete' || mode === 'on') {
            return client.sendMessage(m.chat, {
                text: fmt(`🚫 @${sNum}, stickers are not allowed here.\n│ Sticker deleted.`),
                mentions: [sender]
            });
        }

        if (mode === 'kick') {
            try { await client.groupParticipantsUpdate(m.chat, [sender], 'remove'); } catch (kErr) {}
            return client.sendMessage(m.chat, {
                text: fmt(`🚨 @${sNum} KICKED!\n│ Reason: stickers are not allowed here.\n│ Stickers are banned here! 😈`),
                mentions: [sender]
            });
        }

        const MAX_WARNS = await getWarnLimit(m.chat);
        const count = await addWarn(m.chat, sNum);
        const remaining = MAX_WARNS - count;

        if (count >= MAX_WARNS) {
            await resetWarn(m.chat, sNum);
            try { await client.groupParticipantsUpdate(m.chat, [sender], 'remove'); } catch (kErr) {}
            return client.sendMessage(m.chat, {
                text: fmt(`🚨 @${sNum} KICKED!\n│ Reason: stickers are not allowed here\n│ Warns: ${count}/${MAX_WARNS} — DONE. 😈`),
                mentions: [sender]
            });
        }
        return client.sendMessage(m.chat, {
            text: fmt(`⚠️ @${sNum}, warned!\n│ Reason: stickers are not allowed here\n│ Sticker deleted.\n│ Warns: ${count}/${MAX_WARNS}\n│ ${remaining} more and you're out. 😈`),
            mentions: [sender]
        });
    } catch (e) {}
};
