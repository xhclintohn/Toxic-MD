import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import path from 'path';
import { getCachedSettingsSync } from './settingsCache.js';

const ASSETS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const TRUE_EMOJIS = new Set(['✅', '✔️', '✔', '☑️', '☑', '🟢']);
const FALSE_EMOJIS = new Set(['❌', '✖️', '✖', '🚫', '⛔', '🔴']);

export const stickerFileForReact = (text) => {
    const emoji = String(text || '').trim();
    if (TRUE_EMOJIS.has(emoji)) return 'react-true.webp';
    if (FALSE_EMOJIS.has(emoji)) return 'react-false.webp';
    return 'react-sticker.webp';
};

const _stickerBuffers = new Map();

export const stickerReactEnabled = () => {
    try {
        const value = getCachedSettingsSync()?.stickerreact;
        if (value === true || value === 1) return true;
        if (typeof value === 'string' && ['on', 'true', '1', 'yes', 'enable', 'enabled'].includes(value.toLowerCase().trim())) return true;
        return false;
    } catch {
        return false;
    }
};

const loadSticker = async (file) => {
    if (!_stickerBuffers.has(file)) _stickerBuffers.set(file, await readFile(path.join(ASSETS_DIR, file)));
    return _stickerBuffers.get(file);
};

export const installStickerReact = (client) => {
    if (!client || client._stickerReactInstalled) return client;
    const originalSendMessage = client.sendMessage.bind(client);
    client.sendMessage = async (jid, content, options) => {
        const react = content?.react;
        const targetJid = String(jid || react?.key?.remoteJid || '');
        const isStatus = targetJid === 'status@broadcast' || targetJid.endsWith('@newsletter');
        if (!react?.text || !react?.key?.id || isStatus || !stickerReactEnabled()) {
            return originalSendMessage(jid, content, options);
        }
        try {
            const sticker = await loadSticker(stickerFileForReact(react.text));
            return await originalSendMessage(jid, { reactSticker: { key: react.key, sticker } }, options);
        } catch (stickerError) {
            console.log('⚠️ [STICKERREACT] sticker failed, falling back to emoji:', stickerError?.message || stickerError);
            try {
                return await originalSendMessage(jid, content, options);
            } catch (fallbackError) {
                console.log('❌ [STICKERREACT]:', fallbackError?.message || fallbackError);
                return undefined;
            }
        }
    };
    client._stickerReactInstalled = true;
    return client;
};
