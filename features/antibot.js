import { getGroupSettings, getKnownBots, getSudoUsers } from '../database/config.js';
import { senderIdentity, participantIdentity, matchesIdentity, isAdminIdentity, identityMatchesList, enrichIdentity } from '../lib/targetResolver.js';

const DEV_NUMBER = '254114885159';
const _botIdentity = (client) => participantIdentity({ id: client.user?.id || '', lid: client.user?.lid || '', username: client.user?.username || '' });
const _label = (identity) => identity.username ? '@' + identity.username : (identity.pn ? '@' + identity.pn : '@user');
const _isDev = (identity) => identity.pn === DEV_NUMBER || identity.username === 'xhclinton';
const _isExempt = (client, participants, identity, sudoUsers, meta) => {
    const ownerNum = (process.env.OWNER_NUMBER || '').replace(/\D/g, '').slice(-12);
    return _isDev(identity) || matchesIdentity(identity, _botIdentity(client)) || identityMatchesList(sudoUsers || [], identity) || isAdminIdentity(participants, identity) || !!(meta?.owner && matchesIdentity(identity, participantIdentity(meta.owner))) || !!(ownerNum && identity.pn && identity.pn.slice(-12) === ownerNum);
};
const _trackKeyOf = (identity) => identity.lid ? 'lid:' + identity.lid : (identity.pn || (identity.username ? '@' + identity.username : ''));
const fmt = (msg) => `╭─❏ 「 ANTIBOT 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
const BURST_WINDOW_MS = 3000;
const BURST_THRESHOLD = 10;
const KICK_SCORE = 2;
const MAX_WARNS = 2;
const KICK_IMMUNITY_MS = 30000;
const _burstLog = new Map();
const _warnCount = new Map();
const _recentlyKicked = new Map();
const _processed = new Set();
const _gsCache = new Map();
const _GS_TTL = 30_000;

async function _cachedGS(jid) {
    const now = Date.now();
    const hit = _gsCache.get(jid);
    if (hit && (now - hit.ts) < _GS_TTL) return hit.val;
    const val = await getGroupSettings(jid);
    _gsCache.set(jid, { val, ts: now });
    if (_gsCache.size > 500) { const first = _gsCache.keys().next().value; _gsCache.delete(first); }
    return val;
}

function trackBurst(key) {
    const now = Date.now();
    if (!_burstLog.has(key)) _burstLog.set(key, []);
    const timestamps = _burstLog.get(key).filter(t => now - t < BURST_WINDOW_MS);
    timestamps.push(now);
    _burstLog.set(key, timestamps);
    if (_burstLog.size > 2000) { const first = _burstLog.keys().next().value; _burstLog.delete(first); }
    return timestamps.length >= BURST_THRESHOLD;
}

function _isRecentlyKicked(trackKey) {
    if (!_recentlyKicked.has(trackKey)) return false;
    const ts = _recentlyKicked.get(trackKey);
    if (Date.now() - ts < KICK_IMMUNITY_MS) return true;
    _recentlyKicked.delete(trackKey);
    return false;
}

function _markKicked(trackKey) {
    _recentlyKicked.set(trackKey, Date.now());
    if (_recentlyKicked.size > 2000) { const first = _recentlyKicked.keys().next().value; _recentlyKicked.delete(first); }
}

function _isBotCheck(id, rawKeyJid, identity, mtype) {
    const isBotId = (id.startsWith('3EB0') || id.startsWith('BAE5')) && id.length <= 24;
    const isBotDomain = String(rawKeyJid || '').endsWith('@bot');
    const isLongPn = !!identity.pn && identity.pn.length > 13;
    let isBot = isBotId || isBotDomain || isLongPn;
    if (mtype === 'conversation') {
        isBot = false;
    }
    return isBot;
}

async function punish(client, m, trackKey, mode, forceKick) {
    if (_isRecentlyKicked(trackKey)) return;

    const meta = await client.groupMetadata(m.chat);
    const participants = meta.participants || [];
    const identity = senderIdentity(m, participants);
    if (!identity.participantJid && !identity.mentionJid) return;
    const sudoUsers = await getSudoUsers().catch(() => []);
    if (_isExempt(client, participants, identity, sudoUsers, meta)) return;
    await enrichIdentity(client, identity, { participants, probePn: false }).catch(() => identity);
    if (_isExempt(client, participants, identity, sudoUsers, meta)) return;

    const label = _label(identity);
    const mentionJid = identity.mentionJid || m.key?.participant || m.sender;
    const kickJid = identity.participantJid || mentionJid;
    const isBotAdmin = isAdminIdentity(participants, _botIdentity(client));

    if (!isBotAdmin) {
        const noAdminKey = 'noadmin:' + m.chat;
        if (_isRecentlyKicked(noAdminKey)) return;
        _markKicked(noAdminKey);
        return client.sendMessage(m.chat, {
            text: fmt(`🤖 Spotted ${label} looking bot-like, but I can't act.\n│ Make me admin so ANTIBOT can actually kick bots. 🙄`),
            mentions: [mentionJid]
        }).catch(() => {});
    }

    if (forceKick) {
        _warnCount.delete(trackKey);
        _markKicked(trackKey);
        try { await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove'); } catch {}
        return client.sendMessage(m.chat, {
            text: fmt(`🤖💨 ${label} got YEETED.\n│ Told you not to test me. Bots aren't welcome here, byeee. 🚫`),
            mentions: [mentionJid]
        });
    }

    const count = (_warnCount.get(trackKey) || 0) + 1;
    _warnCount.set(trackKey, count);
    if (_warnCount.size > 5000) { const first = _warnCount.keys().next().value; _warnCount.delete(first); }

    if (count < MAX_WARNS) {
        return client.sendMessage(m.chat, {
            text: fmt(`👀 ${label} smells like a bot to me. Bots aren't allowed!\n│ Warning ${count}/${MAX_WARNS}. Do that again.`),
            mentions: [mentionJid]
        });
    }

    _warnCount.delete(trackKey);
    _markKicked(trackKey);
    try { await client.groupParticipantsUpdate(m.chat, [kickJid], 'remove'); } catch {}
    return client.sendMessage(m.chat, {
        text: fmt(`🤖💨 ${label} got YEETED.\n│ Told you not to test me. Bots aren't welcome here, byeee. 🚫`),
        mentions: [mentionJid]
    });
}

function _withTimeout(promise, ms, label) {
    return Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error('[ANTIBOT TIMEOUT] ' + label + ' took longer than ' + ms + 'ms')), ms))
    ]);
}

export default async (client, m) => {
    try {
        if (!m || !m.chat || !m.chat.endsWith('@g.us')) return;

        const msgId = m.id || m.key?.id || '';
        if (msgId && _processed.has(msgId)) return;
        if (msgId) {
            _processed.add(msgId);
            if (_processed.size > 500) { const first = _processed.values().next().value; _processed.delete(first); }
        }

        const gs = await _withTimeout(_cachedGS(m.chat), 8000, 'getGroupSettings(' + m.chat + ')');
        const mode = gs?.antibot;
        if (!mode || mode === 'off' || mode === 0 || mode === false || mode === '0') return;

        const fromMe = m.key?.fromMe;
        if (fromMe) return;

        const identity = senderIdentity(m);
        if (_isDev(identity)) return;
        const trackId = _trackKeyOf(identity);
        if (!trackId) return;
        const trackKey = m.chat + ':' + trackId;

        if (_isRecentlyKicked(trackKey)) return;

        const mtype = m.mtype || m.messageType || '';
        const rawKeyJid = m.key?.participant || m.key?.participantAlt || '';
        const id = m.id || '';

        const isBot = _isBotCheck(id, rawKeyJid, identity, mtype);

        const knownBots = await _withTimeout(getKnownBots(), 8000, 'getKnownBots()').catch(() => []);
        if (identityMatchesList(knownBots || [], identity)) {
            return punish(client, m, trackKey, mode, true);
        }

        if (!isBot) return;

        const isKickMode = mode === 'kick' || mode === 'remove';
        return punish(client, m, trackKey, mode, isKickMode);
    } catch (e) {
        console.log('❌ [ANTIBOT INTERNAL]:', e?.message || e);
    }
};
