import { getWarnCount, getWarnLimit } from '../../database/config.js';
import middleware from '../../utils/botUtil/middleware.js';
import { resolveTargetIdentity, identityKeys } from '../../lib/targetResolver.js';
const warnKeysOf = (identity) => [...new Set([...identityKeys(identity), identity?.pn, identity?.lid].filter(Boolean))];


export default async (context) => {
    await middleware(context, async () => {
        const { client, m, args } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

        const fmt = (msg) => `╭─❏ 「 WARN COUNT」
│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

        const groupMetadata = await client.groupMetadata(m.chat);
        const participants = groupMetadata.participants;

        const targetIdentity = await resolveTargetIdentity(client, context, { participants }).catch(() => null);
        const target = targetIdentity ? (targetIdentity.participantJid || targetIdentity.jid) : '';
        if (!target) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return await client.sendMessage(m.chat, { text: fmt("Reply to a user, tag them, or type @username / number.") });
        }
        if (!targetIdentity.participant) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return await client.sendMessage(m.chat, { text: fmt("That person is not in this group.") });
        }
        const warnKeys = warnKeysOf(targetIdentity);
        const counts = await Promise.all(warnKeys.map(k => getWarnCount(m.chat, k).catch(() => 0)));
        const count = counts.reduce((sum, n) => sum + (Number(n) || 0), 0);
        const limit = await getWarnLimit(m.chat);
        const remaining = limit - count;

        await client.sendMessage(m.chat, {
            text: `╭─❏ 「 WARN COUNT」
│ 📊 ${targetIdentity.label}\n│ Warns: *${count}/${limit}*\n│ Remaining: *${remaining}*\n│ ${count === 0 ? 'Clean record. For now. 😏' : remaining <= 1 ? "One more and they're OUT. 💀" : 'Walking on thin ice. ⚠️'}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
            mentions: [target]
        });
    });
};
