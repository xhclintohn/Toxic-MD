import { downloadContentFromMessage, getContentType } from '@whiskeysockets/baileys';
import { listGroupStatuses, listChannelPosts, pickMediaFields } from '../../lib/groupStatusStore.js';
import { senderIdentity, participantIdentity } from '../../lib/targetResolver.js';

const fmt = (msg) => `╭─❏ 「 SAVE 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

const typeMap = {
    imageMessage: 'image',
    videoMessage: 'video',
    stickerMessage: 'sticker',
    audioMessage: 'audio',
    pttMessage: 'audio',
    documentMessage: 'document'
};

const WRAPPERS = ['groupStatusMessageV2', 'groupStatusMessage', 'ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'deviceSentMessage', 'documentWithCaptionMessage'];
const MEDIA_KEYS = ['imageMessage', 'videoMessage', 'documentMessage', 'audioMessage', 'stickerMessage'];

function _unwrapContent(msg) {
    let cur = msg;
    for (let i = 0; i < 8 && cur && typeof cur === 'object'; i++) {
        let inner = null;
        for (const w of WRAPPERS) {
            if (cur[w]?.message) { inner = cur[w].message; break; }
        }
        if (!inner) break;
        cur = inner;
    }
    return cur;
}

function _extractStatusContent(rawQuoted) {
    const inner = _unwrapContent(rawQuoted);
    if (!inner || typeof inner !== 'object') return null;
    for (const k of MEDIA_KEYS) {
        if (inner[k]) {
            return { type: k.replace('Message', '').toLowerCase(), media: pickMediaFields(inner[k]), text: inner[k].caption || '' };
        }
    }
    if (inner.extendedTextMessage?.text) return { type: 'text', media: null, text: inner.extendedTextMessage.text };
    if (inner.conversation) return { type: 'text', media: null, text: inner.conversation };
    return null;
}

function _isDownloadable(entry) {
    if (!entry) return false;
    if (entry.type === 'text') return !!entry.text;
    return !!(entry.type && entry.media);
}

async function _forwardQuoted(client, targetJid, quoted, rawQuoted) {
    const fullQuoted = {
        key: {
            remoteJid: quoted.chat || '',
            id: quoted.id || '',
            fromMe: !!quoted.fromMe,
            ...(quoted.sender ? { participant: quoted.sender } : {})
        },
        message: rawQuoted
    };
    await client.sendMessage(targetJid, { forward: fullQuoted, force: true });
}

async function _dlFromWAMessage(client, waMsg, mediaType) {
    try {
        const stream = await downloadContentFromMessage(waMsg, mediaType);
        const chunks = [];
        for await (const chunk of stream) chunks.push(chunk);
        const buf = Buffer.concat(chunks);
        return buf.length > 0 ? buf : null;
    } catch {
        try { return await client.downloadMediaMessage(waMsg); } catch { return null; }
    }
}

async function _sendEntry(client, targetJid, entry, jid) {
    const type = entry.type || '';
    if (type === 'text' || !entry.media) {
        if (entry.text) {
            await client.sendMessage(targetJid, { text: entry.text });
            return true;
        }
        return false;
    }
    const mtype = type + 'Message';
    const mediaType = typeMap[mtype];
    if (!mediaType) return false;
    const waMsg = {
        key: { remoteJid: jid, id: entry.id, participant: entry.participant || '', fromMe: !!entry.fromMe },
        message: { [mtype]: entry.media }
    };
    let buf = null;
    try {
        const stream = await downloadContentFromMessage(entry.media, mediaType);
        const chunks = [];
        for await (const chunk of stream) chunks.push(chunk);
        const raw = Buffer.concat(chunks);
        if (raw.length > 0) buf = raw;
    } catch {}
    if (!buf) buf = await _dlFromWAMessage(client, waMsg, mediaType);
    if (!buf) return false;
    const caption = entry.text || entry.media.caption || '';
    const mime = entry.media.mimetype || '';
    if (type === 'image') {
        await client.sendMessage(targetJid, { image: buf, caption });
    } else if (type === 'video') {
        await client.sendMessage(targetJid, { video: buf, caption });
    } else if (type === 'sticker') {
        await client.sendMessage(targetJid, { sticker: buf });
    } else if (type === 'audio') {
        await client.sendMessage(targetJid, { audio: buf, mimetype: mime || 'audio/ogg; codecs=opus', ptt: !!entry.media.ptt });
    } else if (type === 'document') {
        await client.sendMessage(targetJid, { document: buf, mimetype: mime || 'application/octet-stream', fileName: entry.media.fileName || 'file' });
    }
    return true;
}

function _time(ts) {
    try {
        return new Date(ts).toLocaleString('en-KE', { timeZone: 'Africa/Nairobi', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
}

function _listBody(entries, label) {
    const items = [...entries].reverse().slice(0, 10);
    const lines = [`${label} (${entries.length} on record):`, '│ '];
    items.forEach((e, i) => {
        const who = e.sender && !String(e.sender).includes('@') ? e.sender : (participantIdentity(e.participant || e.sender || '').label || 'Unknown');
        const preview = (e.text || '').replace(/\s+/g, ' ').slice(0, 40);
        lines.push(`│ ${i + 1}. ${e.type || 'status'} — ${who} — ${_time(e.ts)}`);
        if (preview) lines.push(`│    ${preview}`);
    });
    lines.push('│ ', `│ Use .save <number> to save one of these.`);
    return lines.join('\n');
}

export default {
    name: 'save',
    aliases: ['sv'],
    description: 'Saves a message, group status or channel post to your DM. Reply to a message, or run .save in a group for the latest group status.',
    run: async (context) => {
        const { client, m, args, prefix } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

        const identity = senderIdentity(m, context.participants || context.groupMetadata?.participants || []);
        const targetJid = identity.pnJid || identity.lidJid || m.sender;
        const help = fmt(
            'Reply to a message you want to save, or use it like this:\n' +
            `│ ${prefix}save — saves the latest group status here\n` +
            `│ ${prefix}save 2 — saves the 2nd latest group status\n` +
            `│ ${prefix}save list — shows the group statuses I have saved up\n` +
            `│ ${prefix}save <channel id> — saves the latest post from that channel\n` +
            `│ ${prefix}save list <channel id> — lists posts from that channel`
        );

        const done = async () => {
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
        };
        const fail = async (text) => {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return client.sendMessage(m.chat, { text: fmt(text) });
        };

        try {
            if (m.quoted) {
                const mtype = m.quoted.mtype || '';
                await client.sendMessage(m.chat, { react: { text: '💾', key: m.reactKey } });
                const rawQuoted = m.msg?.contextInfo?.quotedMessage || null;
                if (rawQuoted && (rawQuoted.groupStatusMessageV2 || rawQuoted.groupStatusMessage)) {
                    const status = _extractStatusContent(rawQuoted);
                    if (status && (status.text || status.media)) {
                        const ok = await _sendEntry(client, targetJid, { id: m.quoted.id || '', participant: m.quoted.sender || '', fromMe: !!m.quoted.fromMe, type: status.type, media: status.media, text: status.text }, m.chat);
                        if (!ok) return fail('Could not download that status anymore.\n│ It may have expired from WhatsApp.');
                        return done();
                    }
                }
                const caption = m.quoted.text || m.quoted.caption || '';
                const mime = m.quoted.mimetype || '';
                const mediaTypes = ['imageMessage', 'videoMessage', 'stickerMessage', 'audioMessage', 'pttMessage', 'documentMessage'];

                if (mediaTypes.includes(mtype)) {
                    const mediaType = typeMap[mtype];
                    const buf = await _dlFromWAMessage(client, m.quoted, mediaType);
                    if (!buf) throw new Error('download failed');
                    if (mtype === 'imageMessage') {
                        await client.sendMessage(targetJid, { image: buf, caption });
                    } else if (mtype === 'videoMessage') {
                        await client.sendMessage(targetJid, { video: buf, caption });
                    } else if (mtype === 'stickerMessage') {
                        await client.sendMessage(targetJid, { sticker: buf });
                    } else if (mtype === 'audioMessage' || mtype === 'pttMessage') {
                        await client.sendMessage(targetJid, { audio: buf, mimetype: mime || 'audio/ogg; codecs=opus', ptt: mtype === 'pttMessage' });
                    } else if (mtype === 'documentMessage') {
                        await client.sendMessage(targetJid, { document: buf, mimetype: mime || 'application/octet-stream', fileName: m.quoted.fileName || 'file' });
                    }
                } else {
                    const txt = m.quoted.text || m.quoted.caption || '';
                    if (txt) {
                        await client.sendMessage(targetJid, { text: txt });
                    } else {
                        try {
                            await _forwardQuoted(client, targetJid, m.quoted, rawQuoted || { [m.quoted.mtype]: m.quoted });
                        } catch {
                            return fail('I could not save that kind of message yet.\n│ Try saving it as text or media instead.');
                        }
                    }
                }
                return done();
            }

            const first = (args[0] || '').trim();
            const second = (args[1] || '').trim();
            const isChannelArg = (v) => /^\d+@newsletter$/.test(v) || /^\d{15,20}$/.test(v);
            const toChannelJid = (v) => v.endsWith('@newsletter') ? v : v + '@newsletter';

            if (first.toLowerCase() === 'list') {
                if (second && isChannelArg(second)) {
                    const chanJid = toChannelJid(second);
                    const posts = listChannelPosts(chanJid);
                    if (!posts.length) return fail('No posts on record for that channel yet.\n│ I only see posts made while I am online.');
                    return client.sendMessage(m.chat, { text: fmt(_listBody(posts, 'Channel posts')) });
                }
                if (!m.chat?.endsWith('@g.us')) return client.sendMessage(m.chat, { text: help });
                const entries = listGroupStatuses(m.chat);
                if (!entries.length) return fail('No group statuses on record for this group yet.\n│ I only see statuses posted while I am online.');
                return client.sendMessage(m.chat, { text: fmt(_listBody(entries, 'Group statuses')) });
            }

            if (first && isChannelArg(first)) {
                const chanJid = toChannelJid(first);
                const posts = listChannelPosts(chanJid).filter(_isDownloadable);
                if (!posts.length) return fail('No posts on record for that channel yet.\n│ I only see posts made while I am online.');
                const idx = /^\d+$/.test(second) ? Number(second) : 1;
                if (idx < 1 || idx > posts.length) return fail(`That channel only has ${posts.length} post${posts.length === 1 ? '' : 's'} on record.\n│ Try .save ${first} list to see them.`);
                const entry = posts[posts.length - idx];
                const ok = await _sendEntry(client, targetJid, entry, chanJid);
                if (!ok) return fail('Could not download that post anymore.\n│ It may have expired from WhatsApp.');
                return done();
            }

            if (!m.chat?.endsWith('@g.us')) return client.sendMessage(m.chat, { text: help });

            const entries = listGroupStatuses(m.chat).filter(_isDownloadable);
            if (!entries.length) return fail('No group statuses on record for this group yet.\n│ I only see statuses posted while I am online.');
            const idx = first && /^\d+$/.test(first) ? Number(first) : 1;
            if (idx < 1 || idx > entries.length) return fail(`This group only has ${entries.length} status${entries.length === 1 ? '' : 'es'} on record.\n│ Try .save list to see them.`);
            const entry = entries[entries.length - idx];
            const ok = await _sendEntry(client, targetJid, entry, m.chat);
            if (!ok) return fail('Could not download that status anymore.\n│ It may have expired from WhatsApp.');
            return done();
        } catch (err) {
            console.log('❌ [SAVE]:', err?.message || err);
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
        }
    }
};
