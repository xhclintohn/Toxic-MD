import { senderIdentity, participantIdentity, matchesIdentity } from '../lib/targetResolver.js';

const afkMap = new Map();
const _aliases = new Map();

const _label = (identity) => identity.username ? '@' + identity.username : (identity.pn ? '@' + identity.pn : '@user');
const _keysOf = (identity) => {
    const keys = [];
    if (identity.pn) keys.push('pn:' + identity.pn);
    if (identity.lid) keys.push('lid:' + identity.lid);
    if (identity.username) keys.push('@' + identity.username);
    return keys;
};
const _expand = (keys) => {
    const out = new Set(keys);
    for (const key of keys) {
        for (const alias of _aliases.get(key) || []) out.add(alias);
    }
    return [...out];
};
const _learn = (identity) => {
    const keys = _keysOf(identity);
    if (keys.length < 2) return;
    for (const key of keys) {
        if (!_aliases.has(key)) _aliases.set(key, new Set());
        for (const other of keys) if (other !== key) _aliases.get(key).add(other);
    }
    if (_aliases.size > 5000) _aliases.delete(_aliases.keys().next().value);
};
const _entryKeys = (num) => {
    const raw = String(num || '').trim();
    if (!raw) return [];
    if (raw.startsWith('@')) return _expand(['@' + raw.replace(/^@+/, '').toLowerCase()]);
    if (raw.startsWith('lid:')) return _expand([raw]);
    if (raw.endsWith('@lid') || raw.endsWith('@hosted.lid')) return _expand(['lid:' + raw.split('@')[0].split(':')[0].replace(/\D/g, '')]);
    if (raw.includes('@')) return _expand(['pn:' + raw.split('@')[0].split(':')[0].replace(/\D/g, '')]);
    const digits = raw.replace(/\D/g, '');
    return digits ? _expand(['pn:' + digits, 'lid:' + digits]) : [];
};
const _findEntry = (keys) => {
    for (const key of _expand(keys)) {
        if (afkMap.has(key)) return afkMap.get(key);
    }
    return null;
};
const _deleteEntry = (entry) => {
    for (const [key, value] of afkMap) {
        if (value === entry) afkMap.delete(key);
    }
};

function getAllMentioned(m) {
    const allMentions = new Set();
    const msg = m.message || {};
    for (const val of Object.values(msg)) {
        if (!val || typeof val !== 'object') continue;
        const ctx = val.contextInfo || val.message?.contextInfo;
        if (ctx?.mentionedJid) for (const j of ctx.mentionedJid) allMentions.add(j);
        if (ctx?.participant) allMentions.add(ctx.participant);
        if (ctx?.quotedMessage) {
            const qp = ctx.participant;
            if (qp) allMentions.add(qp);
        }
    }
    if (m.mentionedJid) for (const j of m.mentionedJid) allMentions.add(j);
    return [...allMentions].filter(Boolean);
}

export default async (client, m) => {
    if (!m || !m.sender) return;
    const identity = senderIdentity(m);
    _learn(identity);

    const ownEntry = _findEntry(_keysOf(identity));
    if (ownEntry) {
        const { reason, time } = ownEntry;
        const mins = Math.floor((Date.now() - time) / 60000);
        _deleteEntry(ownEntry);
        try {
            await client.sendMessage(m.chat, {
                text: `╭─❏ 「 BACK ONLINE」\n│ ${_label(identity)} finally crawled back.\n│ Was AFK for ${mins} min${mins !== 1 ? 's' : ''}.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                mentions: [identity.mentionJid || m.sender]
            });
        } catch {}
        return;
    }

    if (!afkMap.size) return;
    const mentioned = getAllMentioned(m);
    const alerted = new Set();

    for (const jid of mentioned) {
        const mentionedIdentity = participantIdentity(jid);
        if (matchesIdentity(mentionedIdentity, identity)) continue;
        const entry = _findEntry(_keysOf(mentionedIdentity));
        if (!entry || alerted.has(entry)) continue;
        alerted.add(entry);
        const { reason, time } = entry;
        const mins = Math.floor((Date.now() - time) / 60000);
        try {
            await client.sendMessage(m.chat, {
                text: `╭─❏ 「 AFK ALERT」\n│ ${_label(mentionedIdentity)} is currently AFK.\n│ Reason: ${reason || 'none given 💀'}\n│ Since: ${mins} min${mins !== 1 ? 's' : ''} ago\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                mentions: [jid, identity.mentionJid || m.sender]
            });
        } catch {}
    }
};

export const setAfk = (num, reason) => {
    const entry = { reason, time: Date.now() };
    for (const key of _entryKeys(num)) afkMap.set(key, entry);
    return entry;
};
export const removeAfk = (num) => {
    const entry = _findEntry(_entryKeys(num));
    if (!entry) return false;
    _deleteEntry(entry);
    return true;
};
export const isAfk = (num) => !!_findEntry(_entryKeys(num));
