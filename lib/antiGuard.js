import { getGroupSettings, addWarn, resetWarn, getWarnLimit, getSudoUsers } from '../database/config.js';
import { senderIdentity, participantIdentity, isAdminIdentity, identityMatchesList, matchesIdentity } from './targetResolver.js';

const DEV_NUMBER = '254114885159';
const DEV_USERNAME = 'xhclinton';
const num = (jid) => String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');

export async function enforceAnti(client, m, settingKey, label, reason) {
    const fmt = (msg) => `╭─❏ 「 ${label} 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
    if (!m?.chat?.endsWith('@g.us') || m.key?.fromMe || m.fromMe) return false;
    const early = senderIdentity(m);
    if (early.pn === DEV_NUMBER || early.username === DEV_USERNAME) return false;
    const gs = await getGroupSettings(m.chat);
    const mode = gs?.[settingKey] || 'off';
    if (mode === 'off') return false;
    const meta = await client.groupMetadata(m.chat);
    const participants = meta.participants || [];
    const identity = senderIdentity(m, participants);
    if (identity.pn === DEV_NUMBER || identity.username === DEV_USERNAME) return false;
    const botIdentity = participantIdentity({ id: client.user?.id || '', lid: client.user?.lid || '', username: client.user?.username || '' });
    if (matchesIdentity(identity, botIdentity)) return false;
    const ownerIdentity = participantIdentity({ id: meta.owner || '', lid: meta.ownerLid || '', phoneNumber: meta.ownerPn || '' });
    if (matchesIdentity(identity, ownerIdentity)) return false;
    let sudoUsers = [];
    try { sudoUsers = await getSudoUsers(); } catch {}
    if (identityMatchesList(Array.isArray(sudoUsers) ? sudoUsers : [], identity)) return false;
    if (isAdminIdentity(participants, identity)) return false;
    const tag = identity.username || identity.pn || 'user';
    const mentionJid = identity.mentionJid || m.sender;
    const kickJid = identity.participantJid || identity.mentionJid || m.sender;
    const storeKey = identity.storeKey || identity.pn || (String(m.sender || '').endsWith('@lid') ? 'lid:' + num(m.sender) : num(m.sender));
    if (!isAdminIdentity(participants, botIdentity)) {
        await client.sendMessage(m.chat, { text: fmt(`@${tag} ${reason}.\n│ Make me admin to enforce ${label.toLowerCase()}. 😤`), mentions: [mentionJid] });
        return true;
    }
    try {
        await client.sendMessage(m.chat, { delete: { remoteJid: m.chat, fromMe: false, id: m.key.id, participant: m.key?.participant || identity.participantJid || m.participant || m.sender } });
    } catch {}
    if (mode === 'delete' || mode === 'on') {
        await client.sendMessage(m.chat, { text: fmt(`🚫 @${tag}, ${reason}.\n│ Message deleted.`), mentions: [mentionJid] });
        return true;
    }
    if (mode === 'kick') {
        try { await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove'); } catch {}
        await client.sendMessage(m.chat, { text: fmt(`🚨 @${tag} KICKED!\n│ Reason: ${reason}. 😈`), mentions: [mentionJid] });
        return true;
    }
    const maxWarns = await getWarnLimit(m.chat);
    const count = await addWarn(m.chat, storeKey);
    if (count >= maxWarns) {
        await resetWarn(m.chat, storeKey);
        try { await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove'); } catch {}
        await client.sendMessage(m.chat, { text: fmt(`🚨 @${tag} KICKED!\n│ Reason: ${reason}.\n│ Warns: ${count}/${maxWarns} — DONE. 😈`), mentions: [mentionJid] });
        return true;
    }
    await client.sendMessage(m.chat, { text: fmt(`⚠️ @${tag}, warned!\n│ Reason: ${reason}.\n│ Message deleted.\n│ Warns: ${count}/${maxWarns}\n│ ${maxWarns - count} more and you're out. 😈`), mentions: [mentionJid] });
    return true;
}
