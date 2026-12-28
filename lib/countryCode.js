import { participantIdentity } from './targetResolver.js';

const digitsOf = (value) => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');

function phoneFields(p) {
    if (!p || typeof p !== 'object') return '';
    const raw = p.phoneNumber || p.phone_number || p.pn || p.number || '';
    const n = digitsOf(raw);
    if (n && n.length >= 7 && n.length <= 15) return n;
    return '';
}

function baseJid(p) {
    if (!p) return '';
    if (typeof p === 'string') return p;
    return p.id || p.jid || p.participant || '';
}

function phoneOfParticipant(p, participants, resolveLid) {
    const direct = phoneFields(p);
    if (direct) return direct;
    const base = baseJid(p);
    if (!base) return '';
    if (!String(base).endsWith('@lid') && String(base).includes('@')) {
        const n = digitsOf(base);
        if (n && n.length >= 7 && n.length <= 15) return n;
        return '';
    }
    if (!resolveLid) return '';
    let resolved = null;
    try { resolved = resolveLid(base, participants || []); } catch {}
    if (!resolved || typeof resolved !== 'string') return '';
    if (resolved.endsWith('@s.whatsapp.net')) {
        const n = digitsOf(resolved);
        if (n && n.length >= 7 && n.length <= 15) return n;
        return '';
    }
    const match = (participants || []).find(q => baseJid(q) === resolved);
    if (match) return phoneFields(match);
    return '';
}

function participantIdSet(p) {
    const set = new Set();
    const add = (v) => { const n = digitsOf(v); if (n) set.add(n); };
    if (!p) return set;
    if (typeof p === 'string') { add(p); return set; }
    add(p.id); add(p.jid); add(p.participant);
    add(p.phoneNumber); add(p.phone_number); add(p.pn); add(p.number);
    add(p.lid);
    return set;
}

function matchByCountryCode(participants, code, resolveLid) {
    const clean = digitsOf(code);
    if (!clean) return [];
    const out = [];
    const seen = new Set();
    for (const p of participants || []) {
        const identity = participantIdentity(p);
        const jid = identity.participantJid || baseJid(p);
        if (!jid || seen.has(jid)) continue;
        seen.add(jid);
        const phone = identity.pn || phoneOfParticipant(p, participants, resolveLid || null);
        if (phone && phone.startsWith(clean)) out.push({ jid, phone, identity });
    }
    return out;
}

function parseCountryCodeArg(args) {
    for (const a of args || []) {
        const s = String(a || '').trim();
        if (/^\+?\d{1,4}$/.test(s)) return digitsOf(s);
    }
    return null;
}

export { digitsOf, phoneOfParticipant, participantIdSet, matchByCountryCode, parseCountryCodeArg };
