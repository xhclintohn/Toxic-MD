import { Sticker, StickerTypes } from 'wa-sticker-formatter';
import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { promises as fs } from 'fs';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
import path from 'path';
import { sendInteractive } from '../../lib/sendInteractive.js';
import { patchStickerExif, sendAudioSticker } from '../../lib/audioSticker.js';

async function downloadMedia(mediaMsg, type, fallback) {
    try {
        const stream = await downloadContentFromMessage(mediaMsg, type);
        let buffer = Buffer.from([]);
        for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
        if (buffer.length) return buffer;
    } catch {}
    if (typeof fallback === 'function') {
        try {
            const buffer = await fallback();
            if (buffer && buffer.length) return buffer;
        } catch {}
    }
    return null;
}

function pickSoundSticker(src) {
    if (!src) return null;
    if (src.mtype === 'audioStickerMessage' && src.message?.stickerMessage) {
        const st = src.message.stickerMessage;
        return { stickerMsg: st, audioMsg: st.audioMessage || null };
    }
    if (src.message?.audioStickerMessage?.message?.stickerMessage) {
        const st = src.message.audioStickerMessage.message.stickerMessage;
        return { stickerMsg: st, audioMsg: st.audioMessage || null };
    }
    return null;
}

export default async (context) => {
    const { client, m, pushname } = context;

    await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

    try {
        const sound = pickSoundSticker(m) || pickSoundSticker(m.quoted);
        if (sound) {
            const { stickerMsg, audioMsg } = sound;
            const webpBuf = await downloadMedia(stickerMsg, 'sticker', () => m.quoted?.download?.());
            if (!webpBuf || !webpBuf.length) throw new Error('Failed to download sticker');
            const patched = await patchStickerExif(webpBuf, { packname: pushname || 'ᅠᅠᅠᅠ', author: '' });
            if (audioMsg?.mediaKey) {
                await sendAudioSticker(client, m.chat, patched, audioMsg, {
                    width: stickerMsg.width || 512,
                    height: stickerMsg.height || 512,
                    isAnimated: !!stickerMsg.isAnimated
                });
            } else {
                await client.sendMessage(m.chat, { sticker: patched });
            }
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
            return;
        }

        let mediaMsg = null;

        if (m.message?.imageMessage) {
            mediaMsg = m.message.imageMessage;
        } else if (m.message?.videoMessage) {
            mediaMsg = m.message.videoMessage;
        } else if (m.message?.stickerMessage) {
            mediaMsg = m.message.stickerMessage;
        } else if (m.quoted?.message?.imageMessage) {
            mediaMsg = m.quoted.message.imageMessage;
        } else if (m.quoted?.message?.videoMessage) {
            mediaMsg = m.quoted.message.videoMessage;
        } else if (m.quoted?.message?.stickerMessage) {
            mediaMsg = m.quoted.message.stickerMessage;
        } else if (m.message?.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage) {
            mediaMsg = m.message.extendedTextMessage.contextInfo.quotedMessage.imageMessage;
        } else if (m.message?.extendedTextMessage?.contextInfo?.quotedMessage?.videoMessage) {
            mediaMsg = m.message.extendedTextMessage.contextInfo.quotedMessage.videoMessage;
        } else if (m.message?.extendedTextMessage?.contextInfo?.quotedMessage?.stickerMessage) {
            mediaMsg = m.message.extendedTextMessage.contextInfo.quotedMessage.stickerMessage;
        }

        if (!mediaMsg) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
            return sendInteractive(client, m, '╭─❏ 「 TAKE 」\n│ \n│ Quote or send an image, short video,\n│ or sticker to steal the watermark.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧');
        }

        const mime = mediaMsg.mimetype || '';

        if (!/image|video|webp/.test(mime)) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
            return sendInteractive(client, m, '╭─❏ 「 TAKE 」\n│ \n│ That\'s not an image, video or sticker.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧');
        }

        const videoSeconds = mediaMsg.seconds || 0;
        if (/video/.test(mime) && videoSeconds > 30) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
            return sendInteractive(client, m, '╭─❏ 「 TAKE 」\n│ \n│ Videos must be 30 seconds or shorter.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧');
        }

        const buffer = await client.downloadMediaMessage(mediaMsg);

        if (!buffer || buffer.length === 0) {
            throw new Error('Failed to download media');
        }

        const ext = /webp/.test(mime) ? 'webp' : /video/.test(mime) ? 'mp4' : 'jpg';
        const tempFile = path.join(__dirname, `temp-take-${Date.now()}.${ext}`);
        await fs.writeFile(tempFile, buffer);

        const stickerResult = new Sticker(tempFile, {
            pack: pushname || 'ᅠᅠᅠᅠ',
            author: '',
            type: StickerTypes.FULL,
            categories: ['🤩', '🎉'],
            id: '12345',
            quality: 50,
            background: 'transparent'
        });

        const stickerBuffer = await stickerResult.toBuffer();
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
        await client.sendMessage(m.chat, { sticker: stickerBuffer });

        await fs.unlink(tempFile).catch(() => {});

    } catch (error) {
        console.error('WatermarkSticker error:', error);
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
        await sendInteractive(client, m, '╭─❏ 「 ERROR 」\n│ \n│ Error while creating sticker.\n│ Please try again.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧');
    }
};
