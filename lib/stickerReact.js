import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import path from 'path';
import { getCachedSettingsSync } from './settingsCache.js';

const STICKER_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'react-sticker.webp');

let _stickerBuffer = null;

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

const loadSticker = async () => {
    if (!_stickerBuffer) _stickerBuffer = await readFile(STICKER_PATH);
    return _stickerBuffer;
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
            const sticker = await loadSticker();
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
