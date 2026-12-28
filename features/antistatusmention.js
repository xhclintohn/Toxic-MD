import { getGroupSettings, addWarn, resetWarn, getWarnLimit, getSudoUsers } from '../database/config.js';
import { senderIdentity, participantIdentity, matchesIdentity, isAdminIdentity, identityMatchesList, enrichIdentity } from '../lib/targetResolver.js';

const DEV_NUMBER = '254114885159';
const _botIdentity = (client) => participantIdentity({ id: client.user?.id || '', lid: client.user?.lid || '', username: client.user?.username || '' });
const _label = (identity) => identity.username ? '@' + identity.username : (identity.pn ? '@' + identity.pn : '@user');
const _isDev = (identity) => identity.pn === DEV_NUMBER || identity.username === 'xhclinton';
const _isExempt = (client, participants, identity, sudoUsers, meta) => {
    const ownerNum = (process.env.OWNER_NUMBER || '').replace(/\D/g, '').slice(-12);
    return _isDev(identity) || matchesIdentity(identity, _botIdentity(client)) || identityMatchesList(sudoUsers || [], identity) || !!(meta?.owner && matchesIdentity(identity, participantIdentity(meta.owner))) || !!(ownerNum && identity.pn && identity.pn.slice(-12) === ownerNum);
};
const fmt = (msg) => `╭─❏ 「 ANTISTATUSMENTION 」
│  ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

export default async (client, m) => {
    try {
        if (!m?.message) return;
        if (m.key.fromMe) return;
        if (!m.isGroup) return;
        if (m.mtype !== 'groupStatusMentionMessage') return;
        if (_isDev(senderIdentity(m))) return;

        const groupSettings = await getGroupSettings(m.chat);
        const mode = (groupSettings.antistatusmention || 'off').toLowerCase();
        if (!mode || mode === 'off' || mode === 'false') return;

        const groupMetadata = await client.groupMetadata(m.chat);
        const participants = groupMetadata.participants || [];
        const identity = senderIdentity(m, participants);
        if (!identity.participantJid && !identity.mentionJid) return;
        const sudoUsers = await getSudoUsers().catch(() => []);
        if (_isExempt(client, participants, identity, sudoUsers, groupMetadata)) return;
        const isAdmin = isAdminIdentity(participants, identity);
        await enrichIdentity(client, identity, { participants, probePn: false }).catch(() => identity);
        if (_isExempt(client, participants, identity, sudoUsers, groupMetadata)) return;

        const label = _label(identity);
        const mentionJid = identity.mentionJid || m.key.participant || m.sender;
        const kickJid = identity.participantJid || mentionJid;
        const warnKey = identity.storeKey || kickJid.split('@')[0].split(':')[0];
        const isBotAdmin = isAdminIdentity(participants, _botIdentity(client));

        if (isAdmin || isAdminIdentity(participants, identity)) {
            await client.sendMessage(m.chat, {
                text: fmt(`Admin ${label} dropped a status mention.\nAdmins get a pass — but keep it minimal. 😒`),
                mentions: [mentionJid] });
            return;
        }

        if (!isBotAdmin) {
            await client.sendMessage(m.chat, {
                text: fmt(`${label} sent a status mention.\nMake me admin so I can actually do something about it. 😤`),
                mentions: [mentionJid] });
            return;
        }

        try {
            await client.sendMessage(m.chat, {
                delete: {
                    remoteJid: m.chat,
                    fromMe: false,
                    id: m.key.id,
                    participant: m.key.participant || identity.participantJid || mentionJid } });
        } catch (e) {
        }

        if (mode === 'kick') {
            try {
                await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove');
                await client.sendMessage(m.chat, {
                    text: fmt(`🚫 ${label} KICKED for status mention.\nMessage deleted. Rules aren't optional. 😈`),
                    mentions: [mentionJid] });
            } catch (e) {
                await client.sendMessage(m.chat, {
                    text: fmt(`Tried to kick ${label} for status mention but failed.\nCheck my permissions. 😠`),
                    mentions: [mentionJid] });
            }
            return;
        }

        const MAX_WARNS = await getWarnLimit(m.chat);
        const newCount = await addWarn(m.chat, warnKey);
        const remaining = MAX_WARNS - newCount;

        if (newCount >= MAX_WARNS) {
            await resetWarn(m.chat, warnKey);
            try { await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove'); } catch {}
            await client.sendMessage(m.chat, {
                text: fmt(`🚨 ${label} KICKED!\n│ Reason: Status mention spam\n│ Warns: ${newCount}/${MAX_WARNS}\n│ That's your limit. Get out. 😈`),
                mentions: [mentionJid] });
            return;
        }

        await client.sendMessage(m.chat, {
            text: fmt(`⚠️ ${label}, warned for status mention!\n│ Message deleted.\n│ Warns: ${newCount}/${MAX_WARNS}\n│ ${remaining} more and you're GONE. 😈`),
            mentions: [mentionJid] });
    } catch (err) {
        console.error('[ANTISTATUSMENTION] Error:', err.message);
    }
};
