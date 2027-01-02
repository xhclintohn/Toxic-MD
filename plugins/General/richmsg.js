import { downloadContentFromMessage, generateWAMessageFromContent, prepareWAMessageMedia } from '@whiskeysockets/baileys';
import { randomUUID, randomBytes, createHash } from 'node:crypto';

const fmt = (msg) => `╭─❏ 「 RICH MSG 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
const KEYWORDS = new Set(['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'await', 'async', 'new', 'import', 'from', 'export', 'default', 'try', 'catch', 'throw', 'class', 'extends', 'typeof', 'of', 'in', 'true', 'false', 'null', 'undefined', 'def', 'print', 'None', 'True', 'False']);
const b64 = (v) => Buffer.from(v).toString('base64');
const T = String.fromCharCode(95, 95) + 'typename';
const iso = (s) => String.fromCharCode(8296) + s + String.fromCharCode(8297);
const sec = (text) => ({ view_model: { [T]: 'GenAISingleLayoutViewModel', primitive: { [T]: 'GenAIMarkdownTextUXPrimitive', text } } });
const MAX_BYTES = 64 * 1024 * 1024;
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'application/pdf': 'pdf' };

function highlight(code) {
  const blocks = [];
  const push = (highlightType, codeContent) => {
    if (!codeContent) return;
    const last = blocks[blocks.length - 1];
    if (last && last.highlightType === highlightType) last.codeContent += codeContent;
    else blocks.push({ highlightType, codeContent });
  };
  const re = /(\/\/[^\n]*|#[^\n]*)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)|\b(\d+(?:\.\d+)?)\b|([A-Za-z_$][\w$]*)|(\s+)|(.)/gs;
  let match;
  while ((match = re.exec(code)) !== null) {
    const [full, comment, str, num, word] = match;
    if (comment) push(5, full);
    else if (str) push(3, full);
    else if (num) push(4, full);
    else if (word) {
      const rest = code.slice(re.lastIndex).trimStart();
      if (KEYWORDS.has(word)) push(1, full);
      else if (rest.startsWith('(')) push(2, full);
      else push(0, full);
    } else push(0, full);
  }
  return blocks;
}

function buildRich(text, code, table) {
  const submessages = [];
  if (text) submessages.push({ messageType: 2, messageText: text });
  if (code) submessages.push({ messageType: 5, codeMetadata: { codeLanguage: 'javascript', codeBlocks: highlight(code) } });
  if (table) {
    const rows = table.split(';').map((row) => row.split(',').map((cell) => cell.trim())).filter((row) => row.some(Boolean));
    if (rows.length) submessages.push({ messageType: 4, tableMetadata: { title: 'Toxic-MD', rows: rows.map((items, i) => ({ items, isHeading: i === 0 })) } });
  }
  return {
    messageType: 1,
    submessages,
    contextInfo: {
      forwardingScore: 1,
      isForwarded: true,
      forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
      forwardOrigin: 4
    }
  };
}

function unwrap(msg) {
  let cur = msg;
  for (let i = 0; i < 5 && cur && typeof cur === 'object'; i++) {
    const inner = cur.ephemeralMessage?.message || cur.viewOnceMessage?.message || cur.viewOnceMessageV2?.message || cur.viewOnceMessageV2Extension?.message || cur.documentWithCaptionMessage?.message;
    if (!inner) break;
    cur = inner;
  }
  return cur;
}

async function collect(stream) {
  const chunks = [];
  let total = 0;
  for await (const chunk of stream) {
    total += chunk.length;
    if (total > MAX_BYTES) throw new Error('media too large, 64MB max');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function kindFromMime(mime) {
  const mt = (mime || '').toLowerCase().split(';')[0].trim();
  if (mt === 'image/webp') return 'sticker';
  if (mt.startsWith('image/')) return 'image';
  if (mt.startsWith('video/')) return 'video';
  if (mt.startsWith('audio/')) return 'audio';
  return 'document';
}

async function findMedia(m) {
  const rootMsg = unwrap(m.message || {});
  const quoted = unwrap(rootMsg?.extendedTextMessage?.contextInfo?.quotedMessage || rootMsg?.imageMessage?.contextInfo?.quotedMessage || rootMsg?.videoMessage?.contextInfo?.quotedMessage || rootMsg?.documentMessage?.contextInfo?.quotedMessage || m.quoted?.message || null);
  for (const src of [quoted, rootMsg]) {
    if (!src) continue;
    for (const type of ['image', 'video', 'document', 'audio', 'sticker']) {
      const node = src[type + 'Message'];
      if (!node) continue;
      const mime = node.mimetype || (type === 'sticker' ? 'image/webp' : 'application/octet-stream');
      const buf = await collect(await downloadContentFromMessage(node, type));
      if (!buf.length) throw new Error('downloaded media was empty');
      const name = node.fileName || `toxic-media.${EXT[mime.split(';')[0]] || 'bin'}`;
      return { kind: type, buf, mime, name, caption: (node.caption || '').trim() };
    }
  }
  if (m.quoted && typeof m.quoted.download === 'function') {
    const mime = m.quoted.mimetype || 'application/octet-stream';
    const kind = m.quoted.mtype === 'stickerMessage' ? 'sticker' : kindFromMime(mime);
    const buf = await m.quoted.download();
    if (buf?.length) return { kind, buf, mime, name: m.quoted.fileName || `toxic-media.${EXT[mime.split(';')[0]] || 'bin'}`, caption: '' };
  }
  return null;
}

async function fetchMedia(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error('link download failed: ' + res.status);
  const mime = (res.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim();
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw new Error('link media was empty');
  if (buf.length > MAX_BYTES) throw new Error('media too large, 64MB max');
  let name = '';
  try { name = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() || ''); } catch {}
  if (!name || !name.includes('.')) name = `toxic-media.${EXT[mime] || 'bin'}`;
  return { kind: kindFromMime(mime), buf, mime, name, caption: '' };
}

async function sendRichMedia(client, chat, media, text, code, table) {
  const input = media.kind === 'document'
    ? { document: media.buf, mimetype: media.mime, fileName: media.name }
    : media.kind === 'audio'
      ? { audio: media.buf, mimetype: media.mime }
      : { [media.kind]: media.buf, mimetype: media.mime };
  const out = await prepareWAMessageMedia(input, { upload: client.waUploadToServer });
  const msg = out[media.kind + 'Message'];
  if (!msg) throw new Error('media upload failed');
  const sha = b64(msg.fileSha256);
  const tsMs = Number(msg.mediaKeyTimestamp) * 1000;
  const mediaMeta = { fileSha256: sha, mediaKey: b64(msg.mediaKey), fileEncSha256: b64(msg.fileEncSha256), directPath: msg.directPath, mediaKeyTimestamp: tsMs, mimetype: media.mime };
  const jarvisUrl = 'jarvis-media://' + randomBytes(32).toString('hex');
  const mediaId = createHash('sha256').update(jarvisUrl).digest('hex');
  const label = { image: 'Image', video: 'Video', document: 'Document', audio: 'Audio', sticker: 'Sticker' }[media.kind] || 'Media';
  const before = text || 'Toxic-MD';
  const afterParts = [];
  if (code) afterParts.push('```javascript\n' + code + '\n```');
  if (table) {
    const rows = table.split(';').map((row) => row.split(',').map((cell) => cell.trim())).filter((row) => row.some(Boolean));
    if (rows.length) afterParts.push(rows.map((row) => '| ' + row.join(' | ') + ' |').join('\n'));
  }
  const after = afterParts.join('\n\n');
  const path = 'sandbox://workspace/your_files/' + media.name;
  const display = before + '\n\n![' + media.name + '](' + path + ')' + (after ? '\n\n' + after : '');
  const jarvis = { envelope_version: 1, file_metadata: { [path]: { content_hash: sha, encrypted_media: { direct_path: msg.directPath, file_enc_sha256_b64: b64(msg.fileEncSha256), file_length: media.buf.length, file_sha256_b64: sha, media_key_b64: b64(msg.mediaKey), media_key_timestamp_ms: tsMs, media_transport: 'mmg', media_type: media.kind, mime_type: media.mime }, filename: media.name, mime_type: media.mime, size_bytes: media.buf.length, url: jarvisUrl } }, stream_event_row: { display_text: display, display_text_ready: true, display_text_updated_at_ms: Date.now(), event_name: 'message.assistant', is_thread: true, message_id: 'assistant-msg-' + randomUUID(), occurred_at_ms: Date.now(), payload: {}, resources: [], role: 'assistant', visibility: 'public' } };
  const sections = [sec(before), sec(label + ': ' + iso(media.name))];
  if (after) sections.push(sec(after));
  sections.push(sec('Media in this message can be viewed in ' + iso('WhatsApp') + ' on a device that supports it.'));
  const unified = { response_id: randomUUID(), sections, passthrough_payload: { [T]: 'XMSGGenAIJarvisPayload', envelope_schema_version: '1', jarvis_envelope: JSON.stringify(jarvis) } };
  const rich = { messageType: 'AI_RICH_RESPONSE_TYPE_STANDARD', unifiedResponse: { data: Buffer.from(JSON.stringify(unified)).toString('base64') }, contextInfo: { forwardingScore: 1, isForwarded: true, forwardedAiBotMessageInfo: { botJid: '1807055946647697@bot' }, forwardOrigin: 'META_AI', botMessageSharingInfo: { forwardScore: 1 } } };
  const content = { messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2, messageSecret: randomBytes(32), botMetadata: { unifiedResponseMutation: { mediaDetailsMetadataList: [{ id: mediaId, highResMedia: mediaMeta, previewMedia: mediaMeta }] } } }, botForwardedMessage: { message: { richResponseMessage: rich } } };
  const gen = generateWAMessageFromContent(chat, content, { userJid: client.user.id });
  await client.relayMessage(chat, gen.message, { messageId: gen.key.id, awaitServerAck: true });
  return gen.key.id;
}

export default {
  name: 'richmsg',
  aliases: ['rich', 'richcode'],
  description: 'Sends a Meta AI style rich message with text, code, table or media.',
  run: async (context) => {
    const { client, m, prefix } = context;
    try {
      const bodyStr = (m.body || '').trim();
      const spaceIdx = bodyStr.indexOf(' ');
      let input = spaceIdx !== -1 ? bodyStr.slice(spaceIdx + 1).trim() : '';
      let url = '';
      const urlMatch = input.match(/^(https?:\/\/\S+)\s*(.*)$/s);
      if (urlMatch) { url = urlMatch[1]; input = urlMatch[2].trim(); }
      const parts = input.split('|').map((part) => part.trim());
      const text = parts[0] || '';
      const code = parts[1] || '';
      const table = parts[2] || '';
      const media = await findMedia(m) || (url ? await fetchMedia(url) : null);
      if (!media && !text && !code && !table) {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
        return client.sendMessage(m.chat, { text: fmt(`Usage: ${prefix}richmsg text | code\n│ Reply to image/video/document/audio/sticker, or ${prefix}richmsg <link> text`) });
      }
      await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });
      if (media) {
        await sendRichMedia(client, m.chat, media, text || media.caption, code, table);
      } else {
        const gen = generateWAMessageFromContent(m.chat, {
          botForwardedMessage: { message: { richResponseMessage: buildRich(text || 'Toxic-MD', code, table) } }
        }, { userJid: client.user.id });
        await client.relayMessage(m.chat, gen.message, { messageId: gen.key.id, awaitServerAck: true });
      }
      await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
    } catch (error) {
      console.error('RichMsg Error:', error);
      await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
      return client.sendMessage(m.chat, { text: fmt('Error: ' + error.message) });
    }
  }
};
