import { getWarnCount, addWarn, resetWarn, getGroupSettings } from '../../database/config.js';
import { resolveTargetJid, resolvePhoneNumber } from '../../lib/lidResolver.js';
import { sendInteractive } from '../../lib/sendInteractive.js';
import { primeGroupUsernames } from '../../lib/usernameResolver.js';
import { resolveTargetIdentity, participantIdentity, findParticipantIdentity, identityKeys, identityMatchesList } from '../../lib/targetResolver.js';
const warnKeysOf = (identity) => [...new Set([...identityKeys(identity), identity?.pn, identity?.lid].filter(Boolean))];


const DEV_NUMBER = '254114885159';

export default {
    name: 'warn',
    alias: ['warns', 'warnlist'],
    description: 'Warn a group member',
    run: async (context) => {
        const { client, m, isAdmin, isBotAdmin } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

        if (!m.isGroup) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, `╭─❏ 「 WARN 」
│ Group only command.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }
        if (!isAdmin) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, `╭─❏ 「 WARN 」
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
            return sendInteractive(client, m, `╭─❏ 「 WARN 」
│ Reply to or mention the rat you wanna warn.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }

        const participants = groupParticipants;
        const target = picked?.jid || resolveTargetJid(rawJid, participants) || rawJid;
        if (!target) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, `╭─❏ 「 WARN 」
│ Couldn't find that person in this group.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }

        const _botNum = (client.user.id.split(':')[0].split('@')[0].replace(/\D/g, ''));
        const _botLid = (client.user?.lid || '').split(':')[0].split('@')[0].replace(/\D/g, '');
        const _protected = [DEV_NUMBER, _botNum, _botLid ? 'lid:' + _botLid : '', client.user?.username ? '@' + client.user.username : ''].filter(Boolean);
        if (identityMatchesList(_protected, targetIdentity)) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, `╭─❏ 「 WARN 」
│ That command cannot be used on the dev or the bot.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }

        try {
            const gs = await getGroupSettings(m.chat);
            const warnLimit = gs.warn_limit || 3;
            const warnKeys = warnKeysOf(targetIdentity);
            const storeKey = targetIdentity.storeKey || warnKeys[0] || target.split('@')[0].split(':')[0];
            const priorCounts = await Promise.all(warnKeys.map(k => getWarnCount(m.chat, k).catch(() => 0)));
            const prior = priorCounts.reduce((sum, n) => sum + (Number(n) || 0), 0);
            for (const k of warnKeys) await resetWarn(m.chat, k).catch(() => {});
            let count = prior + 1;
            for (let i = 0; i < Math.min(count, warnLimit); i++) await addWarn(m.chat, storeKey);

            if (count >= warnLimit) {
                await resetWarn(m.chat, storeKey);
                try { await client.groupParticipantsUpdate(m.chat, [target], 'remove'); } catch {}
                await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
                return client.sendMessage(m.chat, {
                    text: `╭─❏ 「 KICKED」
│ ${picked.label} hit \`${count}/${warnLimit}\` warns.\n│ Bye bye rat 👋\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                    mentions: [target]
                });
            }

            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
            return client.sendMessage(m.chat, {
                text: `╭─❏ 「 WARNED」
│ ${picked.label}\n│ Warns: \`${count}/${warnLimit}\`\n│ One more and it's the door.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                mentions: [target]
            });
        } catch (error) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, `╭─❏ 「 WARN 」
│ Failed to warn: ${error.message?.slice(0, 60)}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }
    }
};
