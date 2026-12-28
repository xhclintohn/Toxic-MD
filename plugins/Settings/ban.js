import ownerMiddleware from '../../utils/botUtil/Ownermiddleware.js';
import { getSettings, banUser, getBannedUsers, getSudoUsers } from '../../database/config.js';
import { resolveTargetIdentity, identityKeys, identityMatchesList } from '../../lib/targetResolver.js';
import { sendInteractive } from '../../lib/sendInteractive.js';

const box = (line) => `╭─❏ 「 BAN」
│ ${line}
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

export default async (context) => {
    await ownerMiddleware(context, async () => {
        const { client, m } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });
        const settings = await getSettings();
        if (!settings) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, box('Settings not found.'));
        }
        const target = await resolveTargetIdentity(client, context, { allowUsernameOnly: true }).catch(() => null);
        if (!target || !identityKeys(target).length) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, box('Reply to a user, tag them, or type @username / number.'));
        }
        const botNum = (client.user?.id || '').split(':')[0].split('@')[0].replace(/\D/g, '');
        const botLid = (client.user?.lid || '').split(':')[0].split('@')[0].replace(/\D/g, '');
        if (target.pn === '254114885159' || target.username === 'xhclinton' || (botNum && target.pn === botNum) || (botLid && target.lid === botLid)) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, box('That command cannot be used on the dev or the bot.'));
        }
        const sudoUsers = await getSudoUsers();
        if (identityMatchesList(sudoUsers, target)) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, box('You cannot ban a sudo user.'));
        }
        const bannedUsers = await getBannedUsers();
        if (identityMatchesList(bannedUsers, target)) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, box('This user is already banned.'));
        }
        for (const key of identityKeys(target)) await banUser(key);
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
        return sendInteractive(client, m, box(`${target.display} banned ✅`));
    });
};
