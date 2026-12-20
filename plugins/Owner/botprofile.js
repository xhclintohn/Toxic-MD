import ownerMiddleware from '../../utils/botUtil/Ownermiddleware.js';
import { sendInteractive } from '../../lib/sendInteractive.js';

const fmt = (msg) => `╭─❏ 「 BOT PROFILE 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

export default {
    name: 'botname',
    aliases: ['botbio', 'setbotname', 'setbotbio'],
    description: 'Owner: set bot profile name or bio. Usage: .botname <name> / .botbio <bio>',
    run: async (context) => {
        await ownerMiddleware(context, async () => {
            const { client, m, text, command, prefix } = context;
            if (!text) {
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, fmt(`Usage: *${prefix}botname <name>* or *${prefix}botbio <bio>*`));
            }
            await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
            try {
                if (command === 'botbio' || command === 'setbotbio') {
                    await client.updateProfileStatus(text.slice(0, 139));
                    await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
                    return sendInteractive(client, m, fmt(`Bot bio updated ✅\n│ ${text.slice(0, 139)}`));
                }
                await client.updateProfileName(text.slice(0, 25));
                await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, fmt(`Bot name updated ✅\n│ ${text.slice(0, 25)}`));
            } catch (e) {
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, fmt(`Failed: ${e?.message || e}`));
            }
        });
    }
};
