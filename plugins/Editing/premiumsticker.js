import { generateWAMessageFromContent, prepareWAMessageMedia, downloadMediaMessage, proto } from '@whiskeysockets/baileys';

const fmt = (msg) => `╭─❏ 「 PREMIUM STICKER」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

function patchPremium() {
    if (globalThis.__proStickerPatch) return;
    const T = proto.Message.StickerMessage;
    let native = false;
    try {
        native = Buffer.from(T.encode(T.fromObject({ premium: 1 })).finish()).toString('hex').includes('c00101');
    } catch {}
    if (!native) {
        const oE = T.encode.bind(T);
        const oF = T.fromObject.bind(T);
        T.encode = (msg, writer) => {
            writer = oE(msg, writer);
            if (msg && msg.premium) writer.uint32(192).int32(msg.premium);
            return writer;
        };
        T.fromObject = (obj) => {
            const out = oF(obj);
            if (obj && obj.premium) out.premium = obj.premium;
            return out;
        };
    }
    globalThis.__proStickerPatch = true;
}

function unwrap(msg) {
    let cur = msg || {};
    for (let i = 0; i < 5; i++) {
        const inner = cur.ephemeralMessage?.message || cur.deviceSentMessage?.message || cur.viewOnceMessage?.message || cur.viewOnceMessageV2?.message || cur.viewOnceMessageV2Extension?.message || cur.lottieStickerMessage?.message;
        if (!inner) break;
        cur = inner;
    }
    return cur;
}

export default {
    name: 'premiumsticker',
    aliases: ['premsticker', 'premiumstk', 'premstk', 'topremium', 'toprem'],
    description: 'Turn a sticker into a premium sticker.',
    run: async (context) => {
        const { client, m, prefix } = context;
        try {
            patchPremium();
            const root = unwrap(m.message || {});
            const quotedRaw = root?.extendedTextMessage?.contextInfo?.quotedMessage || root?.imageMessage?.contextInfo?.quotedMessage || root?.videoMessage?.contextInfo?.quotedMessage || root?.stickerMessage?.contextInfo?.quotedMessage || m.quoted?.message || null;
            const quoted = unwrap(quotedRaw || {});
            const sticker = quoted?.stickerMessage || root?.stickerMessage || (m.quoted?.mtype === 'stickerMessage' ? (m.quoted.msg || m.quoted.message?.stickerMessage) : null);
            if (!sticker) {
                return client.sendMessage(m.chat, { text: fmt(`Reply to a sticker with ${prefix}topremium`) });
            }
            await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
            const srcKey = m.quoted?.key || m.key;
            const buf = await downloadMediaMessage({
                key: { remoteJid: m.chat, id: srcKey?.id, participant: srcKey?.participant },
                message: { stickerMessage: { ...sticker } }
            }, 'buffer', {}, {
                logger: { level: 'silent' },
                reuploadRequest: (u) => client.updateMediaMessage(u)
            });
            if (!buf?.length) {
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                return client.sendMessage(m.chat, { text: fmt('Failed to download the sticker.') });
            }
            const { stickerMessage } = await prepareWAMessageMedia({
                sticker: buf,
                isAnimated: !!sticker.isAnimated
            }, { upload: client.waUploadToServer });
            stickerMessage.isAnimated = !!sticker.isAnimated;
            if (sticker.width) stickerMessage.width = sticker.width;
            if (sticker.height) stickerMessage.height = sticker.height;
            stickerMessage.premium = 1;
            const gen = generateWAMessageFromContent(m.chat, { stickerMessage }, { userJid: client.user.id });
            await client.relayMessage(m.chat, gen.message, { messageId: gen.key.id });
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        } catch (e) {
            console.error('PremiumSticker Error:', e);
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return client.sendMessage(m.chat, { text: fmt('Failed. Try again.') });
        }
    }
};
