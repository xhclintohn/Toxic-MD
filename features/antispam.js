import { getGroupSettings, addWarn, resetWarn, getWarnLimit, banUser, getSudoUsers } from '../database/config.js';
import { senderIdentity, participantIdentity, matchesIdentity, isAdminIdentity, identityMatchesList, identityKeys, enrichIdentity } from '../lib/targetResolver.js';

const DEV_NUMBER = '254114885159';
const _botIdentity = (client) => participantIdentity({ id: client.user?.id || '', lid: client.user?.lid || '', username: client.user?.username || '' });
const _label = (identity) => identity.username ? '@' + identity.username : (identity.pn ? '@' + identity.pn : '@user');
const _isDev = (identity) => identity.pn === DEV_NUMBER || identity.username === 'xhclinton';
const _isExempt = (client, participants, identity, sudoUsers, meta) => {
    const ownerNum = (process.env.OWNER_NUMBER || '').replace(/\D/g, '').slice(-12);
    return _isDev(identity) || matchesIdentity(identity, _botIdentity(client)) || identityMatchesList(sudoUsers || [], identity) || isAdminIdentity(participants, identity) || !!(meta?.owner && matchesIdentity(identity, participantIdentity(meta.owner))) || !!(ownerNum && identity.pn && identity.pn.slice(-12) === ownerNum);
};
const _trackKeyOf = (identity) => identity.lid ? 'lid:' + identity.lid : (identity.pn || (identity.username ? '@' + identity.username : ''));
const fmt = (msg) => `╭─❏ 「 ANTISPAM 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
const FLOOD_THRESHOLD = 8;
const FLOOD_WINDOW_MS = 6000;
const REPEAT_THRESHOLD = 4;
const REPEAT_WINDOW_MS = 20000;
const MINUTE_THRESHOLD = 18;
const MINUTE_WINDOW_MS = 60000;
const _msgLog = new Map();
const _textLog = new Map();
const _minuteLog = new Map();
const _cooldown = new Map();

function pruneMap(map, max = 4000) {
    if (map.size > max) {
        const first = map.keys().next().value;
        map.delete(first);
    }
}

function trackTimestamps(map, key, windowMs) {
    const now = Date.now();
    if (!map.has(key)) map.set(key, []);
    const list = map.get(key).filter(t => now - t < windowMs);
    list.push(now);
    map.set(key, list);
    pruneMap(map);
    return list.length;
}

function trackRepeat(key, text, windowMs) {
    const now = Date.now();
    const normalized = String(text || '').trim().toLowerCase().slice(0, 200);
    if (!normalized || normalized.length < 2) return 0;
    if (!_textLog.has(key)) _textLog.set(key, []);
    const list = _textLog.get(key).filter(e => now - e.t < windowMs);
    list.push({ t: now, text: normalized });
    _textLog.set(key, list);
    pruneMap(_textLog);
    return list.filter(e => e.text === normalized).length;
}

function extractBody(m) {
    try {
        if (m.body) return String(m.body);
        if (m.text) return String(m.text);
        if (m.message?.conversation) return String(m.message.conversation);
        if (m.message?.extendedTextMessage?.text) return String(m.message.extendedTextMessage.text);
        if (m.message?.imageMessage?.caption) return String(m.message.imageMessage.caption);
        if (m.message?.videoMessage?.caption) return String(m.message.videoMessage.caption);
    } catch {}
    return '';
}

export default async (client, m) => {
    try {
        if (!m || !m.chat || !m.chat.endsWith('@g.us')) return;
        if (m.key?.fromMe) return;
        const syncIdentity = senderIdentity(m);
        if (_isDev(syncIdentity)) return;

        const gs = await getGroupSettings(m.chat);
        const mode = gs?.antispam || 'off';
        if (mode === 'off' || mode === false || mode === 'false') return;

        const trackId = _trackKeyOf(syncIdentity);
        if (!trackId) return;

        const cdKey = m.chat + ':' + trackId;
        if (_cooldown.has(cdKey) && Date.now() - _cooldown.get(cdKey) < 15000) return;

        const trackKey = cdKey;
        const body = extractBody(m);

        const floodCount = trackTimestamps(_msgLog, trackKey, FLOOD_WINDOW_MS);
        const minuteCount = trackTimestamps(_minuteLog, trackKey, MINUTE_WINDOW_MS);
        const repeatCount = trackRepeat(trackKey, body, REPEAT_WINDOW_MS);

        const isFlood = floodCount >= FLOOD_THRESHOLD;
        const isRepeat = repeatCount >= REPEAT_THRESHOLD;
        const isMinute = minuteCount >= MINUTE_THRESHOLD;

        if (!isFlood && !isRepeat && !isMinute) return;

        _msgLog.delete(trackKey);
        _textLog.delete(trackKey);
        _minuteLog.delete(trackKey);
        _cooldown.set(cdKey, Date.now());

        let reason = 'spamming';
        if (isRepeat) reason = `repeating the same message (${repeatCount}x)`;
        else if (isFlood) reason = `flooding (${floodCount}+ msgs / ${FLOOD_WINDOW_MS / 1000}s)`;
        else if (isMinute) reason = `message flood (${minuteCount}+ / min)`;

        const meta = await client.groupMetadata(m.chat).catch(() => null);
        if (!meta) return;
        const participants = meta.participants || [];
        const identity = senderIdentity(m, participants);
        if (!identity.participantJid && !identity.mentionJid) return;
        const sudoUsers = await getSudoUsers().catch(() => []);
        if (_isExempt(client, participants, identity, sudoUsers, meta)) return;
        await enrichIdentity(client, identity, { participants, probePn: false }).catch(() => identity);
        if (_isExempt(client, participants, identity, sudoUsers, meta)) return;

        const label = _label(identity);
        const mentionJid = identity.mentionJid || m.key.participant || m.sender;
        const kickJid = identity.participantJid || mentionJid;
        const warnKey = identity.storeKey || kickJid.split('@')[0].split(':')[0];
        const isBotAdmin = isAdminIdentity(participants, _botIdentity(client));

        try {
            for (const key of identityKeys(identity)) await banUser(key);
        } catch {}

        try {
            if (m.key) await client.sendMessage(m.chat, {
                delete: {
                    remoteJid: m.chat,
                    fromMe: false,
                    id: m.key.id,
                    participant: m.key.participant || identity.participantJid || mentionJid
                }
            }).catch(() => {});
        } catch {}

        const kickMode = mode === 'kick' || mode === 'hard' || mode === 'strict' || mode === 'ban';

        if (kickMode && isBotAdmin) {
            try { await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove'); } catch {}
            return client.sendMessage(m.chat, {
                text: fmt(`🚨 ${label} removed & banned!\n│ Reason: ${reason}\n│ Bot access revoked.`),
                mentions: [mentionJid]
            });
        }

        let warnCount = 0;
        let MAX_WARNS = 3;
        try {
            MAX_WARNS = await getWarnLimit(m.chat).catch(() => 3) || 3;
            warnCount = await addWarn(m.chat, warnKey).catch(() => 0) || 0;
        } catch {}

        if (warnCount >= MAX_WARNS && isBotAdmin) {
            try { await resetWarn(m.chat, warnKey); } catch {}
            try { await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove'); } catch {}
            return client.sendMessage(m.chat, {
                text: fmt(`🚨 ${label} KICKED!\n│ Reason: ${reason}\n│ Warns: ${warnCount}/${MAX_WARNS}\n│ Banned from bot.`),
                mentions: [mentionJid]
            });
        }

        return client.sendMessage(m.chat, {
            text: fmt(`⚠️ ${label}, stop spamming!\n│ Reason: ${reason}\n│ Warns: ${warnCount}/${MAX_WARNS}\n│ Banned from using the bot.\n│ Keep it up and you're gone.`),
            mentions: [mentionJid]
        });
    } catch (e) {
    }
};
