import { sendInteractive } from '../../lib/sendInteractive.js';

const box = (title, body) => {
    const lines = String(body).split('\n').map(l => l.startsWith('│') ? l : `│ ${l}`).join('\n');
    return `╭─❏ 「 ${title} 」\n${lines}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
};

const unwrapVO = (msg) => {
    if (!msg) return null;
    const voKeys = ['viewOnceMessageV2Extension', 'viewOnceMessageV2', 'viewOnceMessage'];
    for (const k of voKeys) {
        if (msg[k]?.message) return msg[k].message;
    }
    return msg;
};

const mediaKind = (inner) => {
    if (!inner) return null;
    if (inner.imageMessage) return 'image';
    if (inner.videoMessage) return 'video';
    if (inner.audioMessage) return 'audio';
    return null;
};

const hasKeys = (mm) => !!(mm && (mm.url || mm.directPath || mm.mediaKey));

export default async (context) => {
    const { client, m } = context;
    await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});

    if (!m.quoted) {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
        return sendInteractive(client, m, box('VIEW ONCE 2', 'Reply to a view-once image, video or audio.\n│ I will download it with that message\u2019s own keys.'));
    }

    const fail = async (text) => {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
        return sendInteractive(client, m, box('VIEW ONCE 2', text));
    };

    try {
        const quoted = m.msg?.contextInfo?.quotedMessage || null;
        const inner = unwrapVO(quoted);
        const kind = mediaKind(inner);
        const media = kind ? inner[kind + 'Message'] : null;

        let buffer = null;
        let usedKind = kind;
        let usedMedia = media;
        if (media && hasKeys(media)) {
            try {
                buffer = await client.downloadMediaMessage(media);
            } catch (e) {}
        }

        if (!buffer || !buffer.length) {
            try {
                const full = await m.getQuotedObj?.();
                const fullInner = unwrapVO(full?.message || null);
                const fullKind = mediaKind(fullInner);
                const fullMedia = fullKind ? fullInner[fullKind + 'Message'] : null;
                if (fullMedia && hasKeys(fullMedia)) {
                    buffer = await client.downloadMediaMessage(fullMedia);
                    usedKind = fullKind;
                    usedMedia = fullMedia;
                }
            } catch (e) {}
        }

        if (!buffer || !buffer.length) {
            return await fail('WhatsApp stripped the keys from this view-once, so there is nothing to download.\n│ Turn .antiviewonce on BEFORE someone sends one, then use .vv to get the saved copy.');
        }

        const caption = box('VIEW ONCE 2', 'Here is your media.');
        if (usedKind === 'image') {
            await client.sendMessage(m.chat, { image: buffer, caption });
        } else if (usedKind === 'video') {
            await client.sendMessage(m.chat, { video: buffer, caption });
        } else {
            const mime = usedMedia?.mimetype || 'audio/ogg; codecs=opus';
            const isPtt = usedMedia?.ptt !== false;
            await client.sendMessage(m.chat, { audio: buffer, ptt: isPtt, mimetype: mime });
        }
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
    } catch (error) {
        console.error('[VV2]', error?.message || error);
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
        return sendInteractive(client, m, box('VIEW ONCE 2', `Something broke. Please try again.\n│ ${String(error?.message || error).slice(0, 80)}`));
    }
};
