import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { randomBytes } from 'crypto';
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

function _getMediaDomainKey(stickerMsg) {
  const ci = stickerMsg?.contextInfo || null;
  const mdi = ci?.mediaDomainInfo || stickerMsg?.mediaDomainInfo || null;
  const key = mdi?.e2EeMediaKey || null;
  if (!key) return null;
  return key instanceof Uint8Array ? key : (Array.isArray(key) ? Uint8Array.from(key) : null);
}

function _withMediaDomainKey(stickerMsg, key) {
  if (!key) return stickerMsg;
  const base = stickerMsg && typeof stickerMsg === 'object' ? { ...stickerMsg } : {};
  const ci = base.contextInfo && typeof base.contextInfo === 'object' ? { ...base.contextInfo } : {};
  const mdi = ci.mediaDomainInfo && typeof ci.mediaDomainInfo === 'object' ? { ...ci.mediaDomainInfo } : {};
  if (mdi.mediaKeyDomain == null) mdi.mediaKeyDomain = 1;
  mdi.e2EeMediaKey = key;
  ci.mediaDomainInfo = mdi;
  base.contextInfo = ci;
  return base;
}

function _extractMediaDomainKey(source) {
  if (!source || typeof source !== 'object') return null;
  const candidates = [
    source?.contextInfo?.mediaDomainInfo?.e2EeMediaKey,
    source?.mediaDomainInfo?.e2EeMediaKey,
    source?.msg?.contextInfo?.mediaDomainInfo?.e2EeMediaKey,
    source?.msg?.mediaDomainInfo?.e2EeMediaKey,
    source?.message?.stickerMessage?.contextInfo?.mediaDomainInfo?.e2EeMediaKey,
    source?.message?.stickerMessage?.mediaDomainInfo?.e2EeMediaKey
  ];
  for (const c of candidates) {
    if (c) return c instanceof Uint8Array ? c : (Array.isArray(c) ? Uint8Array.from(c) : null);
  }
  return null;
}

function _resolveOutKey(converted, fallbackKey) {
  const src = converted?.e2EeMediaKey || converted?.mediaDomainKey || converted?.e2eMediaKey || null;
  if (src) return src instanceof Uint8Array ? src : (Array.isArray(src) ? Uint8Array.from(src) : null);
  if (fallbackKey) return fallbackKey instanceof Uint8Array ? fallbackKey : (Array.isArray(fallbackKey) ? Uint8Array.from(fallbackKey) : null);
  return Uint8Array.from(randomBytes(32));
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
      const quotedRaw = rootMsg?.extendedTextMessage?.contextInfo?.quotedMessage
        || rootMsg?.imageMessage?.contextInfo?.quotedMessage
        || rootMsg?.videoMessage?.contextInfo?.quotedMessage
        || rootMsg?.stickerMessage?.contextInfo?.quotedMessage
        || m.quoted?.message
        || null;
      const quoted = _unwrap(quotedRaw || {});

      const quotedContextInfo = rootMsg?.extendedTextMessage?.contextInfo
        || rootMsg?.imageMessage?.contextInfo
        || rootMsg?.videoMessage?.contextInfo
        || rootMsg?.stickerMessage?.contextInfo
        || m.quoted?.contextInfo
        || null;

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

      const mediaDomainKey = _getMediaDomainKey(stickerMsg)
        || _extractMediaDomainKey(quotedContextInfo)
        || _extractMediaDomainKey(m.quoted)
        || _extractMediaDomainKey(stickerMsg);
      const stickerForDownload = _withMediaDomainKey(stickerMsg, mediaDomainKey);

      let buffer = null;
      try {
        buffer = await _collect(await downloadContentFromMessage(stickerForDownload, 'sticker'));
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

      const outKey = _resolveOutKey(converted, mediaDomainKey);

      await client.sendMessage(m.chat, {
        sticker: converted.was,
        mimetype: 'application/was',
        isLottie: true,
        premium: 1,
        isAnimated: true,
        width: converted.width,
        height: converted.height,
        accessibilityLabel: converted.accessibilityText || 'Premium sticker',
        contextInfo: {
          mediaDomainInfo: {
            mediaKeyDomain: 1,
            e2EeMediaKey: outKey
          }
        }
      });

      await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
    } catch (error) {
      console.error('PremiumSticker Error:', error);
      await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
      await client.sendMessage(m.chat, { text: _fmt('Error: ' + error.message) });
    }
  }
};