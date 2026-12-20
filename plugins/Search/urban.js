import { sendInteractive } from '../../lib/sendInteractive.js';

const fmt = (msg) => `╭─❏ 「 URBAN 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
const clean = (s) => String(s || '').replace(/\[([^\]]+)\]/g, '$1').trim();

export default {
    name: 'urban',
    aliases: ['urbandictionary', 'ud'],
    description: 'Urban Dictionary definition. Usage: .urban <word>',
    run: async (context) => {
        const { client, m, text, prefix } = context;
        const term = (text || '').trim();
        if (!term) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Usage: *${prefix}urban <word>* 📖`));
        }
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
        try {
            const res = await fetch(`https://api.urbandictionary.com/v0/define?term=${encodeURIComponent(term)}`, { signal: AbortSignal.timeout(15000) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            const top = (data?.list || []).sort((a, b) => (b.thumbs_up || 0) - (a.thumbs_up || 0))[0];
            await client.sendMessage(m.chat, { react: { text: top ? '✅' : '❌', key: m.reactKey } }).catch(() => {});
            if (!top) return sendInteractive(client, m, fmt(`No definition found for *${term}*.`));
            const definition = clean(top.definition).slice(0, 900);
            const example = clean(top.example).slice(0, 400);
            return sendInteractive(client, m, fmt(`*${top.word}*\n│ ${definition}${example ? `\n│ \n│ Example: _${example}_` : ''}\n│ 👍 ${top.thumbs_up || 0}  👎 ${top.thumbs_down || 0}`));
        } catch (e) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Lookup failed: ${e?.message || e}`));
        }
    }
};
