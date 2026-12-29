import { sendInteractive } from '../../lib/sendInteractive.js';
import { resolveNexrayDownload, mediaBuffer } from '../../lib/downloaderChain.js';
import { searchSfile } from '../../lib/elainaFallbacks.js';

export default async (context) => {
  const { client, m, text, prefix } = context;
  await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
  const fmt = (msg) => `╭─❏ 「 SFILE」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
  if (!text) {
    await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
    return sendInteractive(client, m, fmt(`Example: ${prefix}sfile https://sfile.mobi/xxxxx\n│ Or search: ${prefix}sfile naruto`));
  }
  try {
    if (!text.includes('sfile.mobi')) {
      const results = await searchSfile(text.trim());
      const lines = results.map((item, i) => `${i + 1}. ${item.title}\n│ ${item.link}`).join('\n│ ');
      await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
      return sendInteractive(client, m, fmt(`Results for "${text.trim()}":\n│ ${lines}\n│ Send one link back with ${prefix}sfile <link> to download it.`));
    }
    const media = await resolveNexrayDownload('/downloader/sfile', text.trim());
    const buf = await mediaBuffer(media);
    const name = (media.raw?.file_name || media.raw?.name || media.raw?.filename || media.title || 'sfile').slice(0, 80);
    await client.sendMessage(m.chat, { document: buf, fileName: name, mimetype: 'application/octet-stream', caption: fmt(`${name}${media.raw?.size ? `\n│ Size: ${media.raw.size}` : ''}`) });
    await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
  } catch (e) {
    console.error('sfile error:', e);
    await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
    sendInteractive(client, m, fmt(`Failed: ${e.message}`));
  }
};
