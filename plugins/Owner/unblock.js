import ownerMiddleware from '../../utils/botUtil/Ownermiddleware.js';
import { resolveTargetIdentity, unblockIdentity } from '../../lib/targetResolver.js';
import { sendInteractive } from '../../lib/sendInteractive.js';

const box = (title, line) => `╭─❏ 「 ${title}」
│ ${line}
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

export default async (context) => {
    await ownerMiddleware(context, async () => {
        const { client, m } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });
        const target = await resolveTargetIdentity(client, context, { allowUsernameOnly: true }).catch(() => null);
        if (!target || (!target.pn && !target.lid && !target.username)) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, box('UNBLOCK', 'Reply to a user, tag them, or type @username / number.'));
        }
        const result = await unblockIdentity(client, target).catch(() => ({ ok: false }));
        if (!result.ok) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, box('UNBLOCK', 'Could not unblock that user.'));
        }
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
        return sendInteractive(client, m, box('UNBLOCKED', `${target.display} unblocked ✅`));
    });
};
