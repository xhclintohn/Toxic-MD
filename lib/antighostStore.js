import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { participantIdentity, identityKeys } from './targetResolver.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const storeFile = path.join(__dirname, '..', 'data', 'antighost.json');
const FLUSH_MS = 30000;
const DAY_MS = 24 * 60 * 60 * 1000;

let cache = null;
let flushTimer = null;
let dirty = false;

function load() {
    if (cache) return cache;
    try {
        cache = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
        if (!cache || typeof cache !== 'object' || !cache.groups || typeof cache.groups !== 'object') cache = { groups: {} };
    } catch {
        cache = { groups: {} };
    }
    return cache;
}

function save() {
    try {
        fs.mkdirSync(path.dirname(storeFile), { recursive: true });
        fs.writeFileSync(storeFile, JSON.stringify(cache));
        dirty = false;
    } catch {}
}

function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
        flushTimer = null;
        if (dirty) save();
    }, FLUSH_MS);
}

function flushAntighost() {
    if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
    if (dirty) save();
}

function ensureGroup(groupJid) {
    const data = load();
    let g = data.groups[groupJid];
    if (!g || typeof g !== 'object' || !g.users || typeof g.users !== 'object') {
        g = data.groups[groupJid] = { since: Date.now(), users: {} };
        dirty = true;
        scheduleFlush();
    }
    return g;
}

function activityKeyOf(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    if (raw.startsWith('@')) return '@' + raw.slice(1).toLowerCase();
    if (raw.startsWith('lid:')) return raw;
    if (raw.endsWith('@lid') || raw.endsWith('@hosted.lid')) {
        const n = raw.split('@')[0].split(':')[0].replace(/\D/g, '');
        return n ? 'lid:' + n : '';
    }
    if (raw.includes('@')) return raw.split('@')[0].split(':')[0].replace(/\D/g, '');
    return raw;
}

function recordAntighostActivity(groupJid, digitsKey, pushName) {
    const key = activityKeyOf(digitsKey);
    if (!groupJid || !key) return;
    const g = ensureGroup(groupJid);
    const u = g.users[key] || (g.users[key] = { c: 0, l: 0, n: '' });
    u.c += 1;
    u.l = Date.now();
    if (pushName) u.n = String(pushName).slice(0, 64);
    dirty = true;
    scheduleFlush();
}

function getAntighostGroup(groupJid) {
    const data = load();
    const g = data.groups[groupJid];
    if (!g || typeof g !== 'object' || !g.users) return null;
    return g;
}

function listAntighostGroups() {
    return Object.keys(load().groups || {});
}

function clearAntighostGroup(groupJid) {
    const data = load();
    data.groups[groupJid] = { since: Date.now(), users: {} };
    dirty = true;
    flushAntighost();
}

function pruneAntighostGroups(maxAgeMs) {
    const data = load();
    const maxAge = maxAgeMs || 30 * DAY_MS;
    const now = Date.now();
    let changed = false;
    for (const [jid, g] of Object.entries(data.groups || {})) {
        if (!g || typeof g !== 'object') { delete data.groups[jid]; changed = true; continue; }
        const userCount = Object.keys(g.users || {}).length;
        if (userCount === 0 && g.since && (now - g.since) > maxAge) { delete data.groups[jid]; changed = true; continue; }
        for (const [key, u] of Object.entries(g.users || {})) {
            if (!u || typeof u !== 'object' || !u.l || (now - u.l) > maxAge) { delete g.users[key]; changed = true; }
        }
    }
    if (changed) { dirty = true; scheduleFlush(); }
}

function parseDaysArg(text) {
    const m = String(text || '').trim().toLowerCase().match(/^(\d{1,2})\s*d?$/);
    if (!m) return null;
    const n = parseInt(m[1], 10);
    if (n < 1 || n > 30) return null;
    return n;
}

function fmtAgo(lastSeenMs, nowMs) {
    if (!lastSeenMs) return 'never';
    const now = nowMs || Date.now();
    const diff = now - lastSeenMs;
    if (diff <= 0) return 'just now';
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return mins <= 1 ? 'just now' : mins + 'm ago';
    const hours = Math.floor(mins / 60);
    if (hours < 24) return hours + 'h ago';
    return Math.floor(hours / 24) + 'd ago';
}

function chunk(arr, size) {
    const out = [];
    const n = Math.max(1, size || 50);
    for (let i = 0; i < (arr || []).length; i += n) out.push(arr.slice(i, i + n));
    return out;
}

function computeInactive(participants, users, cutoffMs, opts) {
    const lidPhoneCache = (opts && opts.lidPhoneCache) || null;
    const out = [];
    const seen = new Set();
    for (const p of participants || []) {
        const identity = participantIdentity(p);
        const jid = identity.participantJid || ((typeof p === 'string') ? p : (p.id || p.jid || p.participant || ''));
        if (!jid || seen.has(jid)) continue;
        seen.add(jid);
        if (jid.endsWith('@newsletter') || jid.endsWith('@g.us')) continue;
        const keys = new Set(identityKeys(identity));
        const add = (v) => { const n = String(v || '').split('@')[0].split(':')[0].replace(/\D/g, ''); if (n) keys.add(n); };
        if (typeof p === 'string') add(p);
        else { add(p.id); add(p.jid); add(p.participant); add(p.phoneNumber); add(p.phone_number); add(p.pn); add(p.number); add(p.lid); }
        if (identity.pn) keys.add(identity.pn);
        if (identity.lid) { keys.add(identity.lid); keys.add('lid:' + identity.lid); }
        if (identity.username) keys.add('@' + identity.username);
        if (lidPhoneCache) {
            for (const id of [...keys]) {
                const ph = lidPhoneCache.get(id) || lidPhoneCache.get(String(id).replace(/^lid:/, ''));
                if (ph) add(ph);
            }
        }
        let lastSeen = 0;
        let count = 0;
        let name = '';
        let found = false;
        for (const id of keys) {
            const rec = users && users[id];
            if (!rec) continue;
            found = true;
            if ((rec.l || 0) > lastSeen) lastSeen = rec.l || 0;
            count += rec.c || 0;
            if (!name && rec.n) name = rec.n;
        }
        if (!found || lastSeen < cutoffMs) {
            out.push({ jid, lastSeen, count, name, label: identity.label, mentionJid: identity.mentionJid || jid, username: identity.username || '', pn: identity.pn || '', lid: identity.lid || '' });
        }
    }
    return out;
}

export { DAY_MS, recordAntighostActivity, ensureGroup as ensureAntighostGroup, getAntighostGroup, listAntighostGroups, clearAntighostGroup, pruneAntighostGroups, flushAntighost, parseDaysArg, fmtAgo, chunk, computeInactive };
