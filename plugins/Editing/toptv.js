import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { downloadContentFromMessage, generateWAMessageContent } from '@whiskeysockets/baileys';
import { sendInteractive } from '../../lib/sendInteractive.js';

const execFileAsync = promisify(execFile);
const fmt = (msg) => `╭─❏ 「 TOPT V 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

export default {
    name: 'toptv',
    aliases: ['ptv', 'videonote', 'roundvideo'],
    description: 'Convert a replied video into a round PTV video note. Usage: reply video with .toptv',
    run: async (context) => {
        const { client, m, prefix } = context;
        const quoted = m.quoted?.message || m.msg?.contextInfo?.quotedMessage || null;
        const videoMsg = quoted?.videoMessage || m.message?.videoMessage || null;
        if (!videoMsg) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Reply to a video with *${prefix}toptv* 🎥`));
        }
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
        const stamp = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
        const inFile = path.join(os.tmpdir(), `toptv_${stamp}.in`);
        const outFile = path.join(os.tmpdir(), `toptv_${stamp}.mp4`);
        try {
            const stream = await downloadContentFromMessage(videoMsg, 'video');
            const chunks = [];
            for await (const chunk of stream) chunks.push(chunk);
            const buffer = Buffer.concat(chunks);
            if (!buffer.length) throw new Error('empty video');
            await fs.promises.writeFile(inFile, buffer);
            await execFileAsync('ffmpeg', ['-y', '-i', inFile, '-t', '60', '-vf', 'crop=min(iw\\,ih):min(iw\\,ih),scale=480:480', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', outFile], { timeout: 180000 });
            const out = await fs.promises.readFile(outFile);
            const content = await generateWAMessageContent({ video: out }, { upload: client.waUploadToServer });
            const ptv = content.videoMessage;
            if (!ptv) throw new Error('upload failed');
            await client.relayMessage(m.chat, { ptvMessage: ptv }, {});
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        } catch (e) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Failed to make video note: ${e?.message || e}`));
        } finally {
            fs.promises.unlink(inFile).catch(() => {});
            fs.promises.unlink(outFile).catch(() => {});
        }
    }
};
