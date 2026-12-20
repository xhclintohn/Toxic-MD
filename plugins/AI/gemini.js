import { sendInteractive } from '../../lib/sendInteractive.js';
import { groqChat } from '../../lib/groqChat.js';

const fmt = (msg) => `╭─❏ 「 GEMINI 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

async function askGemini(text) {
    const key = process.env.GEMINI_API_KEY || process.env.GEMINI_KEY || '';
    if (!key) return null;
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text }] }] }),
        signal: AbortSignal.timeout(30000)
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    const reply = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
    if (!reply) throw new Error('Gemini returned no text');
    return reply;
}

export default {
    name: 'gemini',
    aliases: ['geminiai'],
    description: 'Ask Gemini AI. Usage: .gemini <question>',
    run: async (context) => {
        const { client, m, text, prefix } = context;
        if (!text) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Give me something to work with.\n│ Example: ${prefix}gemini What is AI?`));
        }
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
        try {
            let reply = null;
            try { reply = await askGemini(text); } catch {}
            if (!reply) {
                const out = await groqChat({ messages: [{ role: 'user', content: text }], temperature: 0.7, max_tokens: 1024 });
                reply = out?.reply;
            }
            if (!reply) throw new Error('no reply from AI');
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(reply));
        } catch (e) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Gemini crashed: ${e?.message || e}`));
        }
    }
};
