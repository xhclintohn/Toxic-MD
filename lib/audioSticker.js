import { proto } from '@whiskeysockets/baileys';
import { randomBytes, createCipheriv, createHmac, createHash, hkdfSync } from 'node:crypto';
import { writeFile, unlink, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fs from 'node:fs';
import webp from 'node-webpmux';

const varint = (n) => {
    const o = [];
    while (n > 127) { o.push((n % 128) | 128); n = Math.floor(n / 128); }
    o.push(n);
    return Buffer.from(o);
};
const ld = (f, body) => Buffer.concat([varint(f * 8 + 2), varint(body.length), body]);
const mediaDomainInfo = (key) => ld(74, Buffer.concat([Buffer.from([0x08, 0x01]), ld(2, key)]));

async function uploadSticker(sock, plain) {
    const mediaKey = randomBytes(32);
    const k = Buffer.from(hkdfSync('sha256', mediaKey, Buffer.alloc(32), 'WhatsApp Image Keys', 112));
    const iv = k.subarray(0, 16);
    const cipher = createCipheriv('aes-256-cbc', k.subarray(16, 48), iv);
    const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
    const mac = createHmac('sha256', k.subarray(48, 80)).update(iv).update(enc).digest().subarray(0, 10);
    const file = Buffer.concat([enc, mac]);
    const tmp = join(tmpdir(), `as-sticker-${randomBytes(8).toString('hex')}.enc`);
    await writeFile(tmp, file);
    try {
        const res = await sock.waUploadToServer(tmp, {
            fileEncSha256B64: createHash('sha256').update(file).digest('base64'),
            mediaType: 'sticker'
        });
        return {
            url: res.mediaUrl || `https://mmg.whatsapp.net${res.directPath}`,
            directPath: res.directPath,
            mediaKey,
            fileEncSha256: createHash('sha256').update(file).digest(),
            fileSha256: createHash('sha256').update(plain).digest(),
            fileLength: plain.length,
            mediaKeyTimestamp: Math.floor(Date.now() / 1000)
        };
    } finally {
        unlink(tmp).catch(() => {});
    }
}

export async function patchStickerExif(webpBuffer, { packname = '', author = '' } = {}) {
    const stamp = randomBytes(6).toString('hex');
    const tmpIn = join(tmpdir(), `take_${stamp}.webp`);
    const tmpOut = join(tmpdir(), `take_${stamp}_out.webp`);
    try {
        fs.writeFileSync(tmpIn, webpBuffer);
        const img = new webp.Image();
        const json = {
            'sticker-pack-id': 'https://github.com/xhclintohn/Toxic-MD',
            'sticker-pack-name': packname,
            'sticker-pack-publisher': author,
            emojis: ['']
        };
        const exifAttr = Buffer.from([0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00]);
        const jsonBuff = Buffer.from(JSON.stringify(json), 'utf-8');
        const exif = Buffer.concat([exifAttr, jsonBuff]);
        exif.writeUIntLE(jsonBuff.length, 14, 4);
        await img.load(tmpIn);
        img.exif = exif;
        await img.save(tmpOut);
        return await readFile(tmpOut);
    } finally {
        fs.unlinkSync(tmpIn);
        fs.unlinkSync(tmpOut);
    }
}

export async function sendAudioSticker(sock, jid, stickerWebp, audioMsg, { width = 512, height = 512, isAnimated = false } = {}) {
    const s = await uploadSticker(sock, stickerWebp);

    const audioBytes = Buffer.concat([
        Buffer.from(proto.Message.AudioMessage.encode(proto.Message.AudioMessage.create({
            url: audioMsg.url || `https://mmg.whatsapp.net${audioMsg.directPath}`,
            mimetype: audioMsg.mimetype || 'audio/ogg; codecs=opus',
            fileSha256: audioMsg.fileSha256,
            fileEncSha256: audioMsg.fileEncSha256,
            fileLength: audioMsg.fileLength,
            mediaKey: audioMsg.mediaKey,
            directPath: audioMsg.directPath,
            mediaKeyTimestamp: audioMsg.mediaKeyTimestamp
        })).finish()),
        ld(17, mediaDomainInfo(audioMsg.mediaKey))
    ]);

    const stickerBase = Buffer.concat([
        Buffer.from(proto.Message.StickerMessage.encode(proto.Message.StickerMessage.create({
            url: s.url, fileSha256: s.fileSha256, fileEncSha256: s.fileEncSha256,
            mediaKey: s.mediaKey, mimetype: 'image/webp', height, width,
            directPath: s.directPath, fileLength: s.fileLength,
            mediaKeyTimestamp: s.mediaKeyTimestamp, isAnimated, stickerSentTs: Date.now()
        })).finish()),
        ld(17, Buffer.concat([mediaDomainInfo(s.mediaKey), ld(82, varint(13001))]))
    ]);

    const futureProofBody = ld(1, ld(26, Buffer.concat([stickerBase, ld(26, audioBytes)])));
    const payload = proto.Message.create({ messageContextInfo: { messageSecret: randomBytes(32) } });
    const RAW = Symbol('rawFields');
    payload[RAW] = [[134, futureProofBody]];

    const originalEncode = proto.Message.encode;
    proto.Message.encode = function (msg, w) {
        const out = originalEncode.call(this, msg, w);
        if (msg && msg[RAW]) for (const [f, body] of msg[RAW]) out.uint32(f * 8 + 2).bytes(body);
        return out;
    };
    try {
        await sock.relayMessage(jid, payload, {});
    } finally {
        proto.Message.encode = originalEncode;
    }
}
