import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { stickerToPremiumWas } from '../../lib/premiumSticker.js';

const _fmt = (msg) => `╭─❏ 「 PREMIUM STICKER 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

function _unwrap(msg) {
  let cur = msg;
  for (let i = 0; i < 5 && cur && typeof cur === 'object'; i++) {
    const inner = cur.ephemeralMessage?.message || cur.viewOnceMessage?.message || cur.viewOnceMessageV2?.message || cur.viewOnceMessageV2Extension?.message || cur.futureProofMessage?.message;
    if (!inner) break;
    cur = inner;
  }
  return cur;
}

async function _collect(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

export default {
  name: 'premiumsticker',
  aliases: ['premsticker', 'premiumstk', 'premstk', 'topremium'],
  description: 'Converts a sticker into a premium sticker.',
  run: async (context) => {
    const { client, m, prefix } = context;

    try {
      await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

      const rootMsg = _unwrap(m.message || {});
      const quoted = _unwrap(rootMsg?.extendedTextMessage?.contextInfo?.quotedMessage
        || rootMsg?.imageMessage?.contextInfo?.quotedMessage
        || rootMsg?.videoMessage?.contextInfo?.quotedMessage
        || rootMsg?.stickerMessage?.contextInfo?.quotedMessage
        || m.quoted?.message
        || null);

      let stickerMsg = rootMsg?.stickerMessage || quoted?.stickerMessage || null;
      let fromQuoted = !!quoted?.stickerMessage && !rootMsg?.stickerMessage;

      if (!stickerMsg && m.quoted?.mtype === 'stickerMessage') {
        stickerMsg = m.quoted.msg || m.quoted.message?.stickerMessage || m.quoted;
        fromQuoted = true;
      }

      if (!stickerMsg) {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
        return client.sendMessage(m.chat, {
          text: _fmt(`Reply to a sticker with ${prefix}premiumsticker\n│ to convert it into a premium sticker.`)
        });
      }

      if (stickerMsg.premium === 1 || stickerMsg.isLottie) {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
        return client.sendMessage(m.chat, {
          text: _fmt('That sticker is already premium.')
        });
      }

      let buffer = null;
      try {
        buffer = await _collect(await downloadContentFromMessage(stickerMsg, 'sticker'));
      } catch {}
      if ((!buffer || !buffer.length)) {
        const fallback = fromQuoted ? m.quoted?.download : m.download;
        if (typeof fallback === 'function') {
          try {
            const out = await fallback.call(fromQuoted ? m.quoted : m);
            buffer = Buffer.isBuffer(out) ? out : await _collect(out);
          } catch {}
        }
      }
      if (!buffer || !buffer.length) {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
        return client.sendMessage(m.chat, { text: _fmt('Failed to download the sticker.') });
      }

      let converted;
      try {
        converted = await stickerToPremiumWas(buffer);
      } catch (e) {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
        return client.sendMessage(m.chat, { text: _fmt('Failed to convert the sticker: ' + e.message) });
      }

      await client.sendMessage(m.chat, {
        sticker: converted.was,
        mimetype: 'application/was',
        isLottie: true,
        premium: 1,
        isAnimated: true,
        width: converted.width,
        height: converted.height,
        accessibilityLabel: converted.accessibilityText || 'Premium sticker'
      });

      await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
    } catch (error) {
      console.error('PremiumSticker Error:', error);
      await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
      await client.sendMessage(m.chat, { text: _fmt('Error: ' + error.message) });
    }
  }
};
