import { sendInteractive } from '../../lib/sendInteractive.js';
import { pixeldrainInfo, fetchBufferBounded, formatBytes } from '../../lib/elainaFallbacks.js';

const MAX_BYTES = 64 * 1024 * 1024;

export default {
    name: 'pixeldrain',
    aliases: ['pdrain', 'pixeldl'],
    description: 'Download a Pixeldrain file from its link',
    run: async (context) => {
        const { client, m, text, prefix } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
        const fmt = (msg) => `╭─❏ 「 PIXELDRAIN」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
        const id = String(text || '').match(/pixeldrain\.com\/u\/([A-Za-z0-9]+)/)?.[1]
            || String(text || '').trim().match(/^[A-Za-z0-9]{6,}$/)?.[0];
        if (!id) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Example: ${prefix}pixeldrain https://pixeldrain.com/u/xxxxxx`));
        }
        try {
            const info = await pixeldrainInfo(id);
            const lines = [
                info.name,
                `Size: ${formatBytes(info.size)}`,
                `Type: ${info.mimeType}`,
                info.views !== undefined ? `Views: ${info.views} | Downloads: ${info.downloads}` : null
            ].filter(Boolean).join('\n│ ');
            if (info.size > MAX_BYTES) {
                await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, fmt(`${lines}\n│ Too big to send here. Direct link:\n│ ${info.downloadUrl}`));
            }
            const attempts = [info.downloadUrl, `https://cdn.pd1.workers.dev/api/file/${encodeURIComponent(info.id)}`];
            let file = null;
            let lastError = null;
            for (const url of attempts) {
                try {
                    file = await fetchBufferBounded(url, { timeout: 15000, maxBytes: MAX_BYTES });
                    break;
                } catch (e) {
                    lastError = e;
                }
            }
            if (!file) throw lastError || new Error('Download failed');
            await client.sendMessage(m.chat, {
                document: file.buffer,
                fileName: info.name.slice(0, 100),
                mimetype: info.mimeType,
                caption: fmt(lines)
            });
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        } catch (e) {
            console.error('pixeldrain error:', e.message);
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Failed: ${e.message}`));
        }
    }
};
