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

export async function enforceAntiIdentity(client, m, settingKey, label, reason, knownMeta) {
    const fmt = (msg) => `╭─❏ 「 ${label} 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
    if (!m?.chat?.endsWith('@g.us') || m.key?.fromMe) return false;
    if (_isDev(senderIdentity(m))) return false;
    const gs = await getGroupSettings(m.chat);
    const mode = gs?.[settingKey] || 'off';
    if (mode === 'off') return false;
    const meta = knownMeta || await client.groupMetadata(m.chat);
    const participants = meta.participants || [];
    const identity = senderIdentity(m, participants);
    if (!identity.participantJid && !identity.mentionJid) return false;
    const sudoUsers = await getSudoUsers().catch(() => []);
    if (_isExempt(client, participants, identity, sudoUsers, meta)) return false;
    await enrichIdentity(client, identity, { participants, probePn: false }).catch(() => identity);
    if (_isExempt(client, participants, identity, sudoUsers, meta)) return false;

    const who = _label(identity);
    const mentionJid = identity.mentionJid || m.key.participant || m.sender;
    const kickJid = identity.participantJid || mentionJid;
    const warnKey = identity.storeKey || kickJid.split('@')[0].split(':')[0];
    const isBotAdmin = isAdminIdentity(participants, _botIdentity(client));

    if (!isBotAdmin) {
        await client.sendMessage(m.chat, { text: fmt(`${who} ${reason}.\n│ Make me admin to enforce ${label.toLowerCase()}. 😤`), mentions: [mentionJid] });
        return true;
    }
    try {
        await client.sendMessage(m.chat, { delete: { remoteJid: m.chat, fromMe: false, id: m.key.id, participant: m.key.participant || identity.participantJid || mentionJid } });
    } catch {}
    if (mode === 'delete' || mode === 'on') {
        await client.sendMessage(m.chat, { text: fmt(`🚫 ${who}, ${reason}.\n│ Message deleted.`), mentions: [mentionJid] });
        return true;
    }
    if (mode === 'kick') {
        try { await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove'); } catch {}
        await client.sendMessage(m.chat, { text: fmt(`🚨 ${who} KICKED!\n│ Reason: ${reason}. 😈`), mentions: [mentionJid] });
        return true;
    }
    const maxWarns = await getWarnLimit(m.chat);
    const count = await addWarn(m.chat, warnKey);
    if (count >= maxWarns) {
        await resetWarn(m.chat, warnKey);
        try { await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove'); } catch {}
        await client.sendMessage(m.chat, { text: fmt(`🚨 ${who} KICKED!\n│ Reason: ${reason}.\n│ Warns: ${count}/${maxWarns} — DONE. 😈`), mentions: [mentionJid] });
        return true;
    }
    await client.sendMessage(m.chat, { text: fmt(`⚠️ ${who}, warned!\n│ Reason: ${reason}.\n│ Message deleted.\n│ Warns: ${count}/${maxWarns}\n│ ${maxWarns - count} more and you're out. 😈`), mentions: [mentionJid] });
    return true;
}

export default async (client, m) => {
    try {
        if (!m?.chat?.endsWith('@g.us') || m.key?.fromMe) return;
        const mentioned = m.mentionedJid || m.msg?.contextInfo?.mentionedJid || [];
        if (!Array.isArray(mentioned) || mentioned.length < 10) return;
        const meta = await client.groupMetadata(m.chat).catch(() => null);
        const total = meta?.participants?.length || 0;
        if (!total || mentioned.length < Math.ceil(total * 0.9)) return;
        const body = m.body || m.text || '';
        const visibleMentions = (body.match(/@/g) || []).length;
        if (visibleMentions >= mentioned.length) return;
        await enforceAntiIdentity(client, m, 'antihidetag', 'ANTIHIDETAG', 'hidden mass-tagging is not allowed here', meta);
    } catch {}
};
