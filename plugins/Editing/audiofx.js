import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { sendInteractive } from '../../lib/sendInteractive.js';

const execFileAsync = promisify(execFile);
const fmt = (msg) => `╭─❏ 「 AUDIO FX 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

const EFFECTS = {
    bass: 'equalizer=f=54:width_type=o:width=2:g=20,equalizer=f=100:width_type=o:width=2:g=12',
    blown: 'acrusher=.1:1:64:0:log',
    deep: 'atempo=0.8,asetrate=44100*0.8',
    fast: 'atempo=1.5',
    fat: 'atempo=0.9,asetrate=44100*0.85',
    nightcore: 'atempo=1.06,asetrate=44100*1.25',
    reverse: 'areverse',
    robot: "afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75",
    slow: 'atempo=0.7',
    tupai: 'atempo=0.5,asetrate=65100',
    earrape: 'volume=4'
};

export default {
    name: 'audiofx',
    aliases: Object.keys(EFFECTS),
    description: 'Audio effects: reply to audio with .bass .nightcore .deep .robot .reverse .slow .fast .fat .blown .tupai',
    run: async (context) => {
        const { client, m, command, prefix } = context;
        const effect = EFFECTS[command] ? command : null;
        if (!effect) {
            return sendInteractive(client, m, fmt(`Reply to an audio / voice note with one of:\n│ ${Object.keys(EFFECTS).map(e => prefix + e).join(' ')}`));
        }
        const quoted = m.quoted?.message || m.msg?.contextInfo?.quotedMessage || null;
        const audioMsg = quoted?.audioMessage || m.message?.audioMessage || null;
        if (!audioMsg) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Reply to an audio or voice note with *${prefix}${effect}* 🎧`));
        }
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
        const stamp = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
        const inFile = path.join(os.tmpdir(), `audiofx_${stamp}.in`);
        const outFile = path.join(os.tmpdir(), `audiofx_${stamp}.ogg`);
        try {
            const stream = await downloadContentFromMessage(audioMsg, 'audio');
            const chunks = [];
            for await (const chunk of stream) chunks.push(chunk);
            const buffer = Buffer.concat(chunks);
            if (!buffer.length) throw new Error('empty audio');
            await fs.promises.writeFile(inFile, buffer);
            await execFileAsync('ffmpeg', ['-y', '-i', inFile, '-af', EFFECTS[effect], '-c:a', 'libopus', '-b:a', '64k', outFile], { timeout: 120000 });
            const out = await fs.promises.readFile(outFile);
            await client.sendMessage(m.chat, { audio: out, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: m });
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        } catch (e) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Failed to apply *${effect}*: ${e?.message || e}`));
        } finally {
            fs.promises.unlink(inFile).catch(() => {});
            fs.promises.unlink(outFile).catch(() => {});
        }
    }
};
