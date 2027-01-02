import { downloadContentFromMessage, generateWAMessageFromContent, prepareWAMessageMedia, proto } from '@whiskeysockets/baileys';
import { randomBytes } from 'node:crypto';

const fmt = (msg) => `╭─❏ 「 PURPLE STATUS 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

function unwrap(msg) {
  let cur = msg;
  for (let i = 0; i < 5 && cur && typeof cur === 'object'; i++) {
    const inner = cur.ephemeralMessage?.message || cur.viewOnceMessage?.message || cur.viewOnceMessageV2?.message || cur.viewOnceMessageV2Extension?.message;
    if (!inner) break;
    cur = inner;
  }
  return cur;
}

async function collect(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function patchAudience() {
  const SAM = proto.ContextInfo.StatusAudienceMetadata;
  const origEncode = SAM.encode;
  const origFrom = SAM.fromObject;
  SAM.encode = function (m, w, q) {
    w = origEncode.call(this, m, w, q);
    if (m?.listName) w.uint32(18).string(m.listName);
    if (m?.listEmoji) w.uint32(26).string(m.listEmoji);
    return w;
  };
  SAM.fromObject = function (d, n) {
    const o = origFrom.call(this, d, n);
    if (d?.listName) o.listName = d.listName;
    if (d?.listEmoji) o.listEmoji = d.listEmoji;
    return o;
  };
  return () => { SAM.encode = origEncode; SAM.fromObject = origFrom; };
}

async function sendPurple(client, jid, mediaType, buffer, caption, attrs) {
  const aud = { audienceType: 1, listName: 'Toxic-MD', listEmoji: '💜' };
  const ctx = { isGroupStatus: true, statusAudienceMetadata: aud };
  let inner;
  if (mediaType === 'image') {
    const media = await prepareWAMessageMedia({ image: buffer }, { upload: client.waUploadToServer });
    inner = { imageMessage: { ...media.imageMessage, caption: caption || '', contextInfo: ctx } };
  } else if (mediaType === 'video') {
    const media = await prepareWAMessageMedia({ video: buffer }, { upload: client.waUploadToServer });
    inner = { videoMessage: { ...media.videoMessage, caption: caption || '', gifPlayback: !!attrs.gifPlayback, mimetype: attrs.mimetype || 'video/mp4', contextInfo: ctx } };
  } else if (mediaType === 'audio') {
    const media = await prepareWAMessageMedia({ audio: buffer, mimetype: attrs.mimetype || 'audio/mp4', ptt: !!attrs.ptt }, { upload: client.waUploadToServer });
    inner = { audioMessage: { ...media.audioMessage, contextInfo: ctx } };
  } else if (mediaType === 'sticker') {
    const media = await prepareWAMessageMedia({ sticker: buffer }, { upload: client.waUploadToServer });
    inner = { stickerMessage: { ...media.stickerMessage, mimetype: attrs.mimetype || 'image/webp', contextInfo: ctx } };
  } else {
    inner = { extendedTextMessage: { text: caption || '', textArgb: 0xffffffff, backgroundArgb: 0xff7b2ff7, contextInfo: ctx } };
  }
  const secret = randomBytes(32);
  const restore = patchAudience();
  try {
    const gen = generateWAMessageFromContent(jid, {
      messageContextInfo: { messageSecret: secret },
      groupStatusMessageV2: { message: { ...inner, messageContextInfo: { messageSecret: secret } } }
    }, { userJid: client.user.id });
    await client.relayMessage(jid, gen.message, { messageId: gen.key.id, awaitServerAck: true, additionalNodes: [{ tag: 'meta', attrs: { is_group_status: 'true' } }] });
    return gen.key.id;
  } finally {
    restore();
  }
}

export default {
  name: 'pstatus',
  aliases: ['purplestatus', 'pstat', 'closestatus'],
  description: 'Posts media or text as a purple close-friends group status.',
  run: async (context) => {
    const { client, m, prefix, IsGroup } = context;
    try {
      const bodyStr = (m.body || '').trim();
      const spaceIdx = bodyStr.indexOf(' ');
      const afterCmd = spaceIdx !== -1 ? bodyStr.slice(spaceIdx + 1).trim() : '';
      const parts = afterCmd.split(/\s+/).filter(Boolean);
      const all = (parts[0] || '').toLowerCase() === 'all';
      const inlineText = (all ? parts.slice(1).join(' ') : afterCmd).trim() || null;

      if (!all && !IsGroup) {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
        return client.sendMessage(m.chat, { text: fmt(`Run in a group, or ${prefix}pstatus all <text>`) });
      }

      const rootMsg = unwrap(m.message || {});
      const quoted = unwrap(rootMsg?.extendedTextMessage?.contextInfo?.quotedMessage || rootMsg?.imageMessage?.contextInfo?.quotedMessage || rootMsg?.videoMessage?.contextInfo?.quotedMessage || m.quoted?.message || null);
      let mediaType = null;
      let sourceMsg = null;
      let caption = inlineText;
      let attrs = {};
      for (const src of [rootMsg, quoted]) {
        if (!src || mediaType) continue;
        for (const type of ['image', 'video', 'audio', 'sticker']) {
          const node = src[type + 'Message'];
          if (!node) continue;
          mediaType = type;
          sourceMsg = node;
          attrs = { mimetype: node.mimetype || null, gifPlayback: !!node.gifPlayback, ptt: !!node.ptt };
          if (!caption && node.caption && node.caption.trim() !== bodyStr) caption = node.caption.trim();
          break;
        }
      }
      if (!mediaType && m.quoted && typeof m.quoted.download === 'function') {
        const mt = (m.quoted.mimetype || '').toLowerCase();
        if (m.quoted.mtype === 'stickerMessage' || mt === 'image/webp') mediaType = 'sticker';
        else if (mt.includes('image') || m.quoted.mtype === 'imageMessage') mediaType = 'image';
        else if (mt.includes('video') || m.quoted.mtype === 'videoMessage') mediaType = 'video';
        else if (mt.includes('audio') || m.quoted.mtype === 'audioMessage') mediaType = 'audio';
        if (mediaType) sourceMsg = { _buf: await m.quoted.download() };
      }
      if (!caption && quoted) caption = (quoted.conversation || quoted.extendedTextMessage?.text || '').trim() || null;
      if (!sourceMsg && !caption) {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
        return client.sendMessage(m.chat, { text: fmt(`Reply to media or add text.\n│ Example: ${prefix}pstatus Hello 💜`) });
      }

      await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });
      let buffer = null;
      if (sourceMsg && mediaType) {
        buffer = sourceMsg._buf || await collect(await downloadContentFromMessage(sourceMsg, mediaType));
        if (!buffer?.length) throw new Error('downloaded media was empty');
      }

      const targets = all ? Object.keys(await client.groupFetchAllParticipating()) : [m.chat];
      if (!targets.length) throw new Error('Bot is not in any groups.');
      let ok = 0;
      let lastError = null;
      for (const jid of targets) {
        try { await sendPurple(client, jid, mediaType, buffer, caption, attrs); ok++; }
        catch (e) { lastError = e; }
        if (targets.length > 1) await new Promise((r) => setTimeout(r, 500));
      }
      if (!ok) throw lastError || new Error('send failed');
      await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
      if (all) return client.sendMessage(m.chat, { text: fmt(`💜 Purple status posted to ${ok}/${targets.length} groups ✅`) });
    } catch (error) {
      console.error('PStatus Error:', error);
      await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
      return client.sendMessage(m.chat, { text: fmt('Error: ' + error.message) });
    }
  }
};
