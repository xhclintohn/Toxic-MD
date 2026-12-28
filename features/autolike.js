import { getCachedSettingsSync } from '../lib/settingsCache.js';

const _EMOJIS = ['❤️', '🔥', '😂', '😍', '👏', '🥰', '💯', '😭', '🤣', '🙏', '👌', '💪', '🤩', '😎', '🥳', '✨', '💀', '🤯', '😤', '💅', '👀', '🎉', '😈', '🤫', '🫶'];
const _clean = (jid) => String(jid || '').replace(/:\d+@/, '@');

async function autolike(client, message) {
    try {
        const { key, message: msg } = message;
        const remoteJid = key.remoteJid;
        if (remoteJid !== 'status@broadcast' || !key.id || msg?.protocolMessage) return;
        if (key.fromMe) return;
        const settings = getCachedSettingsSync() || {};
        const configuredEmoji = settings.autolikeemoji;
        let emoji;
        if (!configuredEmoji || configuredEmoji === 'random') {
            emoji = _EMOJIS[Math.floor(Math.random() * _EMOJIS.length)];
        } else {
            emoji = configuredEmoji;
        }
        const participant = _clean(key.participant || key.remoteJidAlt || '');
        const reactKey = participant ? { ...key, participant } : key;
        const isLid = participant.endsWith('@lid') || participant.endsWith('@hosted.lid');
        const botJid = _clean(isLid ? (client.user?.lid || '') : (client.user?.id || ''));
        const statusJidList = [...new Set([participant, botJid].filter(jid => jid && (isLid ? (jid.endsWith('@lid') || jid.endsWith('@hosted.lid')) : !(jid.endsWith('@lid') || jid.endsWith('@hosted.lid')))))];
        await client.sendMessage(remoteJid, { react: { key: reactKey, text: emoji } }, statusJidList.length ? { statusJidList } : undefined);
        await client.readMessages([reactKey]);
    } catch {}
}

export default autolike;
