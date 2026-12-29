import { sendInteractive } from '../../lib/sendInteractive.js';
import { uploadTempUrl } from '../../lib/toUrl.js';
import { memegenUrl, fetchBufferBounded } from '../../lib/elainaFallbacks.js';

export default {
    name: 'memegen',
    aliases: ['memeimg', 'makememe'],
    description: 'Put top and bottom text on a replied image',
    run: async (context) => {
        const { client, m, text, prefix } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
        const fmt = (msg) => `╭─❏ 「 MEME GEN」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
        const parts = String(text || '').split('|').map(part => part.trim());
        const top = parts[0] || '';
        const bottom = parts[1] || '';
        const directUrl = parts.find(part => /^https?:\/\//i.test(part));
        if (!top && !bottom) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Reply to an image with:\n│ ${prefix}memegen top text | bottom text`));
        }
        try {
            let background = directUrl;
            if (!background) {
                const quoted = m.message?.imageMessage ? m : m.quoted;
                if (!quoted || typeof quoted.download !== 'function') {
                    await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                    return sendInteractive(client, m, fmt(`Reply to an image with:\n│ ${prefix}memegen top text | bottom text`));
                }
                const buffer = await quoted.download();
                if (!buffer?.length) throw new Error('Could not download that image');
                background = await uploadTempUrl(buffer, 'jpg');
            }
            const shot = await fetchBufferBounded(memegenUrl(top, bottom, background), { timeout: 15000, typePrefix: 'image/' });
            await client.sendMessage(m.chat, { image: shot.buffer, caption: fmt('Done.') });
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        } catch (e) {
            console.error('memegen error:', e.message);
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Failed: ${e.message}`));
        }
    }
};
