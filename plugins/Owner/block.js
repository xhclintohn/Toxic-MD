import ownerMiddleware from '../../utils/botUtil/Ownermiddleware.js';
import { resolveTargetIdentity, identityFromJid, blockIdentity } from '../../lib/targetResolver.js';
import { sendInteractive } from '../../lib/sendInteractive.js';

const box = (title, line) => `╭─❏ 「 ${title}」
│ ${line}
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

export default async (context) => {
    await ownerMiddleware(context, async () => {
        const { client, m, text } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });
        let target = await resolveTargetIdentity(client, context, { allowUsernameOnly: true }).catch(() => null);
        if (!target && !m.isGroup && !m.quoted && !text) {
            target = await identityFromJid(client, m.chat, { source: 'chat' }).catch(() => null);
        }
        if (!target || (!target.pn && !target.lid && !target.username)) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, box('BLOCK', 'Reply to a user, tag them, or type @username / number.'));
        }
        const botNum = (client.user?.id || '').split(':')[0].split('@')[0].replace(/\D/g, '');
        const botLid = (client.user?.lid || '').split(':')[0].split('@')[0].replace(/\D/g, '');
        if (target.pn === '254114885159' || target.username === 'xhclinton' || (botNum && target.pn === botNum) || (botLid && target.lid === botLid)) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, box('BLOCK', 'That command cannot be used on the dev or the bot.'));
        }
        const result = await blockIdentity(client, target, { chat: m.chat, m }).catch(() => ({ ok: false }));
        if (!result.ok) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, box('BLOCK', 'Could not block that user.'));
        }
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
        const line = result.layer === 'local_blocklist'
            ? `${target.display} blocked on the bot. WhatsApp hides their number, so this is bot-side only.`
            : `${target.display} blocked ✅`;
        return sendInteractive(client, m, box('BLOCKED', line));
    });
};
