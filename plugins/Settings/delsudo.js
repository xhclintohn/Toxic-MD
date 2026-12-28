import ownerMiddleware from '../../utils/botUtil/Ownermiddleware.js';
import { getSudoUsers, removeSudoUser } from '../../database/config.js';
import { resolveTargetIdentity, identityKeys, identityMatchesList, findListEntries } from '../../lib/targetResolver.js';
import { sendInteractive } from '../../lib/sendInteractive.js';

const box = (line) => `╭─❏ 「 DELSUDO」
│ ${line}
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

export default async (context) => {
    await ownerMiddleware(context, async () => {
        const { client, m } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });
        const target = await resolveTargetIdentity(client, context, { allowUsernameOnly: true }).catch(() => null);
        if (!target || !identityKeys(target).length) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, box('Reply to a user, tag them, or type @username / number.'));
        }
        const sudoUsers = await getSudoUsers();
        if (!identityMatchesList(sudoUsers, target)) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, box(`${target.display} is not sudo.`));
        }
        for (const key of [...new Set([...findListEntries(sudoUsers, target), ...identityKeys(target)])]) await removeSudoUser(key);
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
        return sendInteractive(client, m, box(`${target.display} removed from sudo ✅`));
    });
};
