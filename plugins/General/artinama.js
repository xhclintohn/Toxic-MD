import { sendInteractive } from '../../lib/sendInteractive.js';
import { primbonName } from '../../lib/elainaFallbacks.js';

export default {
    name: 'artinama',
    aliases: ['namemeaning', 'artinamasaya'],
    description: 'Meaning of a name from Primbon (Indonesian)',
    run: async (context) => {
        const { client, m, text, prefix } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
        const fmt = (msg) => `╭─❏ 「 ARTI NAMA」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
        if (!text) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Example: ${prefix}artinama Clinton\n│ Result comes back in Indonesian.`));
        }
        try {
            const meaning = await primbonName(text.trim());
            await sendInteractive(client, m, fmt(meaning.split('\n').join('\n│ ')));
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        } catch (e) {
            console.error('artinama error:', e.message);
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Failed: ${e.message}`));
        }
    }
};
