import { sendInteractive } from '../../lib/sendInteractive.js';
import { searchKusonime } from '../../lib/elainaFallbacks.js';

export default {
    name: 'kusonime',
    aliases: ['kuso'],
    description: 'Search Kusonime anime posts',
    run: async (context) => {
        const { client, m, text, prefix } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
        const fmt = (msg) => `╭─❏ 「 KUSONIME」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
        if (!text) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Example: ${prefix}kusonime naruto`));
        }
        try {
            const results = await searchKusonime(text.trim());
            const lines = results.map((item, i) => `${i + 1}. ${item.title}\n│ ${item.link}`).join('\n│ ');
            await sendInteractive(client, m, fmt(`Results for "${text.trim()}":\n│ ${lines}`));
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        } catch (e) {
            console.error('kusonime error:', e.message);
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Failed: ${e.message}`));
        }
    }
};
