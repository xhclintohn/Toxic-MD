import { getGroupSettings, addWarn, resetWarn, getWarnLimit } from '../database/config.js';
import { resolveTargetJid } from './lidResolver.js';

const DEV_NUMBER = '254114885159';
const num = (jid) => (jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const idSet = (p) => {
    const ids = new Set();
    for (const v of [p.phoneNumber, p.phone_number, p.pn, p.id, p.jid, p.lid]) {
        const n = num(v || '');
        if (n) ids.add(n);
    }
    return ids;
};

export async function enforceAnti(client, m, settingKey, label, reason) {
    const fmt = (msg) => `╭─❏ 「 ${label} 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
    if (!m?.chat?.endsWith('@g.us') || m.key?.fromMe) return false;
    if (num(m.sender) === DEV_NUMBER) return false;
    const gs = await getGroupSettings(m.chat);
    const mode = gs?.[settingKey] || 'off';
    if (mode === 'off') return false;
    const meta = await client.groupMetadata(m.chat);
    const sender = resolveTargetJid(m.sender, meta.participants) || m.sender;
    const sNum = num(sender);
    const botRaw = client.decodeJid ? client.decodeJid(client.user.id) : (client.user?.id || '');
    const senderIds = new Set([sNum, num(m.sender), num(m.key?.participant), num(m.key?.participantAlt)].filter(Boolean));
    const botIds = new Set([num(botRaw), num(client.user?.lid)].filter(Boolean));
    const isAdminOf = (ids) => meta.participants.some(p => (p.admin === 'admin' || p.admin === 'superadmin') && [...ids].some(n => idSet(p).has(n)));
    if (isAdminOf(senderIds)) return false;
    if (!isAdminOf(botIds)) {
        await client.sendMessage(m.chat, { text: fmt(`@${sNum} ${reason}.\n│ Make me admin to enforce ${label.toLowerCase()}. 😤`), mentions: [sender] });
        return true;
    }
    try {
        await client.sendMessage(m.chat, { delete: { remoteJid: m.chat, fromMe: false, id: m.key.id, participant: m.participant || m.sender } });
    } catch {}
    if (mode === 'delete' || mode === 'on') {
        await client.sendMessage(m.chat, { text: fmt(`🚫 @${sNum}, ${reason}.\n│ Message deleted.`), mentions: [sender] });
        return true;
    }
    if (mode === 'kick') {
        try { await client.groupParticipantsUpdate(m.chat, [sender], 'remove'); } catch {}
        await client.sendMessage(m.chat, { text: fmt(`🚨 @${sNum} KICKED!\n│ Reason: ${reason}. 😈`), mentions: [sender] });
        return true;
    }
    const maxWarns = await getWarnLimit(m.chat);
    const count = await addWarn(m.chat, sNum);
    if (count >= maxWarns) {
        await resetWarn(m.chat, sNum);
        try { await client.groupParticipantsUpdate(m.chat, [sender], 'remove'); } catch {}
        await client.sendMessage(m.chat, { text: fmt(`🚨 @${sNum} KICKED!\n│ Reason: ${reason}.\n│ Warns: ${count}/${maxWarns} — DONE. 😈`), mentions: [sender] });
        return true;
    }
    await client.sendMessage(m.chat, { text: fmt(`⚠️ @${sNum}, warned!\n│ Reason: ${reason}.\n│ Message deleted.\n│ Warns: ${count}/${maxWarns}\n│ ${maxWarns - count} more and you're out. 😈`), mentions: [sender] });
    return true;
}
