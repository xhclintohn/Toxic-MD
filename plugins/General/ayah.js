import { sendInteractive } from '../../lib/sendInteractive.js';
import { fetchAyah } from '../../lib/elainaFallbacks.js';

export default {
    name: 'ayah',
    aliases: ['quran', 'alquran'],
    description: 'Get a Quran ayah by number, or a random one',
    run: async (context) => {
        const { client, m, text, prefix } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
        const fmt = (msg) => `╭─❏ 「 AYAH」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
        const raw = String(text || '').trim();
        const number = raw ? Number(raw) : 1 + Math.floor(Math.random() * 6236);
        if (raw && !Number.isInteger(number)) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Example: ${prefix}ayah 262\n│ Or just ${prefix}ayah for a random one.`));
        }
        try {
            const ayah = await fetchAyah(number);
            const lines = [
                `${ayah.surahName}${ayah.surahNumber ? ` (${ayah.surahNumber})` : ''}${ayah.numberInSurah ? ` - ayah ${ayah.numberInSurah}` : ''}`,
                ayah.surahArabic || null,
                '',
                ayah.text,
                ayah.audio ? `Audio: ${ayah.audio}` : null
            ].filter(line => line !== null).join('\n│ ');
            await sendInteractive(client, m, fmt(lines));
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        } catch (e) {
            console.error('ayah error:', e.message);
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Failed: ${e.message}`));
        }
    }
};
