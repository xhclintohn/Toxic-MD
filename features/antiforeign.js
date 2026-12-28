import { getGroupSettings, getSudoUsers } from '../database/config.js';
import { participantIdentity, findParticipantIdentity, matchesIdentity, isAdminIdentity, identityMatchesList, enrichIdentity } from '../lib/targetResolver.js';

const DEV_NUMBER = '254114885159';
const _botIdentity = (client) => participantIdentity({ id: client.user?.id || '', lid: client.user?.lid || '', username: client.user?.username || '' });
const _label = (identity) => identity.username ? '@' + identity.username : (identity.pn ? '@' + identity.pn : '@user');
const _isDev = (identity) => identity.pn === DEV_NUMBER || identity.username === 'xhclinton';
const _isExempt = (client, participants, identity, sudoUsers, meta) => {
    const ownerNum = (process.env.OWNER_NUMBER || '').replace(/\D/g, '').slice(-12);
    return _isDev(identity) || matchesIdentity(identity, _botIdentity(client)) || identityMatchesList(sudoUsers || [], identity) || isAdminIdentity(participants, identity) || !!(meta?.owner && matchesIdentity(identity, participantIdentity(meta.owner))) || !!(ownerNum && identity.pn && identity.pn.slice(-12) === ownerNum);
};

export default async (client, event) => {
    try {
        if (!event || event.action !== 'add') return;

        const groupSettings = await getGroupSettings(event.id);
        if (!groupSettings?.antiforeign) return;

        const metadata = await client.groupMetadata(event.id);
        const participants = metadata.participants || [];
        const botIdentity = _botIdentity(client);
        if (!botIdentity.pn) return;
        if (!isAdminIdentity(participants, botIdentity)) return;

        const botCountryPrefix = botIdentity.pn.slice(0, 2);
        const sudoUsers = await getSudoUsers().catch(() => []);

        for (const participant of event.participants || []) {
            let identity = participantIdentity(participant);
            if (typeof participant === 'string' && participant.trim().startsWith('@')) identity.username = participant.trim().replace(/^@+/, '').toLowerCase();
            if (typeof participant === 'string' && participant.trim().startsWith('lid:')) { identity.lid = participant.trim().slice(4).replace(/\D/g, ''); identity.lidJid = identity.lid ? identity.lid + '@lid' : ''; identity.mentionJid = identity.lidJid; }
            const inGroup = findParticipantIdentity(participants, identity);
            if (inGroup) {
                const merged = participantIdentity(inGroup.participant);
                merged.username = identity.username || merged.username;
                if (!merged.pn && identity.pn) merged.pn = identity.pn;
                if (!merged.lid && identity.lid) merged.lid = identity.lid;
                identity = merged;
                identity.pnJid = identity.pn ? identity.pn + '@s.whatsapp.net' : '';
                identity.lidJid = identity.lid ? identity.lid + '@lid' : '';
                identity.mentionJid = identity.participantJid || identity.lidJid || identity.pnJid || '';
                identity.storeKey = identity.pn || (identity.lid ? 'lid:' + identity.lid : (identity.username ? '@' + identity.username : ''));
            }
            if (!identity.participantJid && !identity.mentionJid && !identity.username) continue;
            if (_isExempt(client, participants, identity, sudoUsers, metadata)) continue;
            if (!identity.pn) {
                await enrichIdentity(client, identity, { participants, probePn: false }).catch(() => identity);
                if (_isExempt(client, participants, identity, sudoUsers, metadata)) continue;
            }
            if (!identity.pn) continue;

            const isForeign = !identity.pn.startsWith(botCountryPrefix);
            if (!isForeign) continue;

            const label = _label(identity);
            const mentionJid = identity.mentionJid || identity.participantJid || identity.pnJid;
            const kickJid = identity.participantJid || mentionJid;
            if (!kickJid) continue;
            try {
                await client.groupParticipantsUpdate(event.id, [kickJid], 'remove');
                await client.sendMessage(event.id, {
                    text: `╭─❏ 「 ANTIFOREIGN」\n│ 🚫 ${label} was removed.\n│ Foreign numbers not allowed here!\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                    mentions: [mentionJid]
                });
            } catch {}
        }
    } catch (err) {
        console.error('[ANTIFOREIGN] Error:', err.message);
    }
};
