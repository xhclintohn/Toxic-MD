import { resetWarn } from '../../database/config.js';
import { resolveTargetJid } from '../../lib/lidResolver.js';
import { sendInteractive } from '../../lib/sendInteractive.js';
import { primeGroupUsernames } from '../../lib/usernameResolver.js';
import { resolveTargetIdentity, participantIdentity, findParticipantIdentity, identityKeys, identityMatchesList } from '../../lib/targetResolver.js';
const warnKeysOf = (identity) => [...new Set([...identityKeys(identity), identity?.pn, identity?.lid].filter(Boolean))];


export default {
    name: 'resetwarn',
    alias: ['delwarn', 'clearwarn'],
    description: 'Reset warns for a user',
    run: async (context) => {
        const { client, m, isAdmin, isBotAdmin } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

        if (!m.isGroup) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, `╭─❏ 「 RESETWARN 」
│ Group only.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }
        if (!isAdmin) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, `╭─❏ 「 RESETWARN 」
│ Admin only.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }

        const groupMeta = await client.groupMetadata(m.chat);
        const groupParticipants = groupMeta.participants;
        primeGroupUsernames(client, groupMeta, { chat: m.chat }).catch(() => {});

        let targetIdentity = await resolveTargetIdentity(client, context, { participants: groupParticipants }).catch(() => null);
        let rawJid = targetIdentity?.participantJid || targetIdentity?.jid || m.quoted?.sender || m.mentionedJid?.[0];
        if (!targetIdentity && rawJid) targetIdentity = findParticipantIdentity(groupParticipants, participantIdentity(rawJid)) || participantIdentity(rawJid);
        const picked = targetIdentity ? { jid: targetIdentity.participantJid || targetIdentity.jid, label: targetIdentity.label } : null;
        if (!rawJid) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, `╭─❏ 「 RESETWARN 」
│ Reply or mention the user.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }

        const participants = groupParticipants;
        const target = picked?.jid || resolveTargetJid(rawJid, participants) || rawJid;
        if (!target) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, `╭─❏ 「 RESETWARN 」
│ Couldn't find that person in this group.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }

        for (const k of warnKeysOf(targetIdentity)) await resetWarn(m.chat, k).catch(() => {});
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });

        return client.sendMessage(m.chat, {
            text: `╭─❏ 「 RESETWARN 」
│ Warns cleared for ${picked.label} 🧹\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
            mentions: [target]
        });
    }
};
