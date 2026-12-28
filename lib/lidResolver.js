import fs from 'fs';
import path from 'path';
import { isPnUser, isLidUser, areJidsSameUser } from '@whiskeysockets/baileys';

const SESSION_DIRS = [
    path.resolve('./Session'),
    path.resolve('./session'),
    path.resolve('./auth_info_baileys'),
    path.resolve(process.cwd(), 'Session')
];

function digitsOnly(value) {
    if (!value) return '';
    return String(value).split('@')[0].split(':')[0].replace(/\D/g, '');
}

function getParticipantPhone(p) {
    if (!p || typeof p !== 'object') return null;
    const phoneNumber = p.phoneNumber || p.phone_number || p.pn || p.number || '';
    if (phoneNumber) {
        const num = digitsOnly(phoneNumber);
        const lidNum = getParticipantLidNum(p);
        if (num && num !== lidNum && num.length >= 7 && num.length <= 15) return num;
    }
    const base = p.id || p.jid || p.participant || '';
    if (base && !String(base).endsWith('@lid') && String(base).includes('@')) {
        const num = digitsOnly(base);
        if (num && num.length >= 7 && num.length <= 15) return num;
    }
    return null;
}

function getParticipantLidNum(p) {
    if (!p || typeof p !== 'object') return null;
    const base = p.id || p.jid || '';
    if (base && (String(base).endsWith('@lid') || String(base).endsWith('@hosted.lid'))) {
        return digitsOnly(base) || null;
    }
    const lid = p.lid || '';
    if (lid && (String(lid).endsWith('@lid') || String(lid).endsWith('@hosted.lid'))) {
        return digitsOnly(lid) || null;
    }
    return null;
}

function resolveSenderIdentifiers(key) {
    if (!key) return { jid: null, lid: null, username: null };
    const primary = key.participant || key.remoteJid;
    const alternate = key.participantAlt || key.remoteJidAlt;
    let jid = null;
    let lid = null;
    const isPn = (v) => isPnUser?.(v) || (typeof v === 'string' && (v.endsWith('@s.whatsapp.net') || v.endsWith('@hosted')));
    const isLid = (v) => isLidUser?.(v) || (typeof v === 'string' && (v.endsWith('@lid') || v.endsWith('@hosted.lid')));
    if (isPn(primary)) {
        jid = primary;
    } else if (isPn(alternate)) {
        jid = alternate;
    }
    if (isLid(primary)) {
        lid = primary;
    } else if (isLid(alternate)) {
        lid = alternate;
    }
    const username = key.participantUsername || key.remoteJidUsername || key.username || null;
    return { jid, lid, username };
}

const reverseMissCache = new Map();
const REVERSE_MISS_TTL_MS = 60 * 1000;

const _sessionIndex = { at: 0, map: new Map() };
function buildSessionIndex() {
    const map = new Map();
    for (const dir of SESSION_DIRS) {
        try {
            if (!fs.existsSync(dir)) continue;
            for (const f of fs.readdirSync(dir)) {
                if (!f.startsWith('lid-mapping-') || !f.endsWith('.json')) continue;
                try {
                    const raw = fs.readFileSync(path.join(dir, f), 'utf8');
                    const parsed = JSON.parse(raw);
                    const nameNum = digitsOnly(f.replace('lid-mapping-', '').replace('.json', '').replace('_reverse', ''));
                    let val = '';
                    if (typeof parsed === 'string') val = digitsOnly(parsed);
                    else if (parsed && typeof parsed === 'object') val = digitsOnly(parsed.pn || parsed.phone || parsed.jid || parsed.id || parsed.lid || '');
                    if (!nameNum || !val || nameNum === val) continue;
                    if (f.includes('_reverse')) map.set(nameNum, val);
                    else if (!map.has(val)) map.set(val, nameNum);
                } catch {}
            }
        } catch {}
    }
    _sessionIndex.at = Date.now();
    _sessionIndex.map = map;
    
    return map;
}
function readReverseMappingFromSession(lidNum) {
    if (!lidNum) return null;
    const missAt = reverseMissCache.get(lidNum);
    if (missAt && (Date.now() - missAt) < REVERSE_MISS_TTL_MS) return null;
    if (missAt) reverseMissCache.delete(lidNum);
    let map = _sessionIndex.map;
    if (!map.size || (Date.now() - _sessionIndex.at) > 120000) map = buildSessionIndex();
    let phone = map.get(lidNum) || null;
    if (!phone && (Date.now() - _sessionIndex.at) > 60000) {
        map = buildSessionIndex();
        phone = map.get(lidNum) || null;
    }
    if (phone && phone.length >= 7 && phone.length <= 15 && phone !== lidNum) return phone;
    reverseMissCache.set(lidNum, Date.now());
    if (reverseMissCache.size > 2000) reverseMissCache.delete(reverseMissCache.keys().next().value);
    return null;
}

function cachePair(lidNum, phoneNum) {
    if (!lidNum || !phoneNum || lidNum === phoneNum) return;
    if (globalThis.lidPhoneCache) globalThis.lidPhoneCache.set(String(lidNum), String(phoneNum));
    if (globalThis.phoneLidCache) globalThis.phoneLidCache.set(String(phoneNum), String(lidNum));
    try {
        if (typeof globalThis.cacheLidPhone === 'function') globalThis.cacheLidPhone(String(lidNum), String(phoneNum));
    } catch {}
}

function resolveJidFromLid(lidJid, participants) {
    if (!lidJid) return null;
    const lidNum = digitsOnly(lidJid);
    if (!lidNum) return null;

    if (globalThis.lidPhoneCache) {
        const cached = globalThis.lidPhoneCache.get(lidNum);
        if (cached) {
            const num = digitsOnly(cached);
            if (num && num !== lidNum && num.length >= 7 && num.length <= 15) {
                return num + '@s.whatsapp.net';
            }
        }
    }

    if (globalThis.resolvePhoneFromLid) {
        try {
            const phone = globalThis.resolvePhoneFromLid(lidJid);
            if (phone && typeof phone === 'string' && !phone.endsWith('@lid')) {
                const num = digitsOnly(phone);
                if (num && num !== lidNum && num.length >= 7 && num.length <= 15) {
                    cachePair(lidNum, num);
                    return num + '@s.whatsapp.net';
                }
            }
        } catch {}
    }

    const fromSession = readReverseMappingFromSession(lidNum);
    if (fromSession) {
        cachePair(lidNum, fromSession);
        return fromSession + '@s.whatsapp.net';
    }

    if (participants && participants.length > 0) {
        for (const p of participants) {
            const pLidNum = getParticipantLidNum(p);
            if (pLidNum && pLidNum === lidNum) {
                const phone = getParticipantPhone(p);
                if (phone && phone !== lidNum) {
                    cachePair(lidNum, phone);
                    return phone + '@s.whatsapp.net';
                }
                const base = p.id || p.jid || '';
                if (base && !String(base).endsWith('@lid')) {
                    const num = digitsOnly(base);
                    if (num && num.length >= 7 && num.length <= 15) {
                        cachePair(lidNum, num);
                        return num + '@s.whatsapp.net';
                    }
                }
            }
        }
    }

    return null;
}

function resolveTargetJid(rawJid, participants) {
    if (!rawJid) return null;
    const domain = (String(rawJid).split('@')[1] || '').toLowerCase();
    const num = digitsOnly(rawJid);
    if (!num) return null;

    if (domain === 'lid' || domain === 'hosted.lid' || String(rawJid).endsWith('@lid')) {
        const resolved = resolveJidFromLid(rawJid, participants);
        if (resolved) return resolved;
        return rawJid;
    }

    if (domain === 's.whatsapp.net' || domain === 'hosted') {
        return num + '@s.whatsapp.net';
    }

    if (participants && participants.length > 0) {
        const match = participants.find(p => {
            const phone = getParticipantPhone(p);
            if (phone && (phone === num || phone.endsWith(num) || num.endsWith(phone))) return true;
            const base = p.id || p.jid || '';
            if (base && !String(base).endsWith('@lid')) {
                const pNum = digitsOnly(base);
                if (pNum && (pNum === num || pNum.endsWith(num) || num.endsWith(pNum))) return true;
            }
            return false;
        });
        if (match) {
            const phone = getParticipantPhone(match);
            if (phone) return phone + '@s.whatsapp.net';
            const base = match.id || match.jid || '';
            if (base) return base;
        }
    }

    return num + '@s.whatsapp.net';
}

function resolvePhoneNumber(rawJid, participants) {
    if (!rawJid) return '';
    const domain = (String(rawJid).split('@')[1] || '').toLowerCase();
    const num = digitsOnly(rawJid);
    if (domain === 'lid' || String(rawJid).endsWith('@lid')) {
        const resolved = resolveJidFromLid(rawJid, participants);
        if (resolved) return digitsOnly(resolved);
        return '';
    }
    return num;
}

function pickBestJid(key, participants) {
    if (!key) return null;
    const { jid, lid } = resolveSenderIdentifiers(key);
    if (jid && !String(jid).endsWith('@lid')) {
        const num = digitsOnly(jid);
        if (num && num.length >= 7 && num.length <= 15) {
            if (lid) cachePair(digitsOnly(lid), num);
            return num + '@s.whatsapp.net';
        }
        return jid;
    }
    if (lid) {
        const resolved = resolveJidFromLid(lid, participants);
        if (resolved) return resolved;
        return lid;
    }
    const primary = key.participant || key.remoteJid;
    if (primary) return resolveTargetJid(primary, participants) || primary;
    return null;
}

const _resolveInFlight = new Map();
const _resolveMiss = new Map();
const _metaInFlight = new Map();
async function groupMetaCached(client, chatJid) {
    const cache = globalThis._toxicGroupMetaCache;
    const hit = cache?.get?.(chatJid);
    if (hit && (Date.now() - hit.time) < 300000) return hit.data;
    if (_metaInFlight.has(chatJid)) return _metaInFlight.get(chatJid);
    const p = (async () => {
        try {
            const meta = await Promise.race([
                client.groupMetadata(chatJid),
                new Promise((_, rej) => setTimeout(() => rej(new Error('meta_timeout')), 1500))
            ]);
            if (cache) cache.set(chatJid, { data: meta, time: Date.now() });
            return meta;
        } catch { return hit?.data || null; }
        finally { _metaInFlight.delete(chatJid); }
    })();
    _metaInFlight.set(chatJid, p);
    return p;
}
async function resolveSenderJidInner(rawJid, chatJid, client, msgKey = null) {
    const lidNum = digitsOnly(rawJid);
    const keyIds = resolveSenderIdentifiers(msgKey);
    const keyMatchesRaw = !!msgKey && !!keyIds.lid && digitsOnly(keyIds.lid) === lidNum;
    if (msgKey && !keyMatchesRaw) 
    if (msgKey && keyMatchesRaw) {
        const best = pickBestJid(msgKey, null);
        if (best && !String(best).endsWith('@lid')) return best;
        const { jid } = resolveSenderIdentifiers(msgKey);
        if (jid && String(jid).endsWith('@s.whatsapp.net')) {
            const num = digitsOnly(jid);
            if (num && num !== lidNum && num.length >= 7 && num.length <= 15) {
                cachePair(lidNum, num);
                return num + '@s.whatsapp.net';
            }
        }
        const altPn = msgKey.participantAlt || msgKey.remoteJidAlt;
        if (altPn && String(altPn).endsWith('@s.whatsapp.net')) {
            const num = digitsOnly(altPn);
            if (num && num !== lidNum && num.length >= 7 && num.length <= 15) {
                cachePair(lidNum, num);
                return num + '@s.whatsapp.net';
            }
        }
    }
    const syncResolved = resolveJidFromLid(rawJid, null);
    if (syncResolved) return syncResolved;
    const missAt = _resolveMiss.get(lidNum);
    if (missAt && (Date.now() - missAt) < 60000) return rawJid;
    if (globalThis.resolvePhoneFromLidAsync) {
        try {
            const phone = await Promise.race([
                globalThis.resolvePhoneFromLidAsync(rawJid),
                new Promise(r => setTimeout(() => r(null), 800))
            ]);
            if (phone && typeof phone === 'string') {
                const num = digitsOnly(phone);
                if (num && num !== lidNum && num.length >= 7 && num.length <= 15) {
                    cachePair(lidNum, num);
                    return num + '@s.whatsapp.net';
                }
            }
        } catch {}
    }
    if (client?.signalRepository?.lidMapping?.getPNForLID) {
        try {
            const pn = await Promise.race([
                client.signalRepository.lidMapping.getPNForLID(rawJid),
                new Promise(r => setTimeout(() => r(null), 800))
            ]);
            if (pn && typeof pn === 'string') {
                const num = digitsOnly(pn);
                if (num && num !== lidNum && num.length >= 7 && num.length <= 15) {
                    cachePair(lidNum, num);
                    return num + '@s.whatsapp.net';
                }
            }
        } catch {}
    }
    if (client && typeof client.onWhatsApp === 'function') {
        try {
            const res = await Promise.race([
                client.onWhatsApp(rawJid),
                new Promise(r => setTimeout(() => r(null), 3000))
            ]);
            const entry = Array.isArray(res) ? res[0] : null;
            const pnCand = entry?.jid || entry?.pn || '';
            
            if (pnCand && String(pnCand).endsWith('@s.whatsapp.net')) {
                const num = digitsOnly(pnCand);
                if (num && num !== lidNum && num.length >= 7 && num.length <= 15) {
                    cachePair(lidNum, num);
                    try { await client.signalRepository?.lidMapping?.storeLIDPNMappings?.([{ pn: num + '@s.whatsapp.net', lid: rawJid }]); } catch {}
                    return num + '@s.whatsapp.net';
                }
            }
        } catch (e) {  }
    }
    if (chatJid && String(chatJid).endsWith('@g.us') && client) {
        try {
            const meta = await groupMetaCached(client, chatJid);
            for (const p of meta?.participants || []) {
                const pLidRaw = p.lid || p.id || p.jid || '';
                const pLid = digitsOnly(pLidRaw);
                if (pLid !== lidNum) continue;
                const phone = getParticipantPhone(p);
                if (phone) {
                    cachePair(lidNum, phone);
                    return phone + '@s.whatsapp.net';
                }
                const pBase = p.id || p.jid || '';
                if (pBase && !String(pBase).endsWith('@lid')) {
                    const phone2 = digitsOnly(pBase);
                    if (phone2) {
                        cachePair(lidNum, phone2);
                        return phone2 + '@s.whatsapp.net';
                    }
                }
            }
        } catch {}
    }
    _resolveMiss.set(lidNum, Date.now());
    if (_resolveMiss.size > 2000) _resolveMiss.delete(_resolveMiss.keys().next().value);
    
    return rawJid;
}
async function resolveSenderJid(rawJid, chatJid, client, msgKey = null) {
    if (!rawJid) return rawJid;
    if (!String(rawJid).endsWith('@lid')) return rawJid;
    const lidNum = digitsOnly(rawJid);
    if (_resolveInFlight.has(lidNum)) return _resolveInFlight.get(lidNum);
    const p = resolveSenderJidInner(rawJid, chatJid, client, msgKey)
        .then(r => {  return r; })
        .catch(() => rawJid)
        .finally(() => _resolveInFlight.delete(lidNum));
    _resolveInFlight.set(lidNum, p);
    return p;
}

function pnFromKey(key) {
    if (!key || typeof key !== 'object') return null;
    const alt = key.participantAlt || key.remoteJidAlt;
    if (alt && String(alt).endsWith('@s.whatsapp.net')) {
        const num = digitsOnly(alt);
        if (num && num.length >= 7 && num.length <= 15) return num + '@s.whatsapp.net';
    }
    const primary = key.participant || key.remoteJid;
    if (primary && String(primary).endsWith('@s.whatsapp.net')) {
        const num = digitsOnly(primary);
        if (num && num.length >= 7 && num.length <= 15) return num + '@s.whatsapp.net';
    }
    return null;
}

function pnFromStoredMessage(msg) {
    if (!msg || typeof msg !== 'object') return null;
    const sender = msg.sender || '';
    if (sender && String(sender).endsWith('@s.whatsapp.net')) {
        const num = digitsOnly(sender);
        if (num && num.length >= 7 && num.length <= 15) return num + '@s.whatsapp.net';
    }
    const fromKey = pnFromKey(msg.key || null);
    if (fromKey) return fromKey;
    return null;
}

async function resolveQuotedJid(rawJid, opts = {}) {
    if (!rawJid) return null;
    if (!String(rawJid).endsWith('@lid')) return rawJid;
    const lidNum = digitsOnly(rawJid);
    const chatJid = opts.chatJid || null;
    const quotedChatJid = opts.quotedChatJid || null;
    const isGroup = !!opts.isGroup;
    const client = opts.client || null;
    const store = opts.store || null;
    const getMessage = opts.getMessage || null;
    const quotedId = opts.quotedId || null;
    const resolved = await resolveSenderJid(rawJid, chatJid, client).catch(() => null);
    if (resolved && !String(resolved).endsWith('@lid')) return resolved;
    if (quotedId) {
        try {
            const candidates = [];
            if (store && typeof store.loadMessage === 'function') {
                for (const jid of [chatJid, quotedChatJid]) {
                    if (!jid) continue;
                    try {
                        const found = store.loadMessage(jid, quotedId);
                        if (found) candidates.push(found);
                    } catch {}
                }
            }
            if (getMessage) {
                try {
                    const row = await Promise.race([
                        Promise.resolve(getMessage(quotedId)),
                        new Promise(r => setTimeout(() => r(null), 2000))
                    ]);
                    if (row) {
                        candidates.push(row);
                        if (row.message) candidates.push(row.message);
                    }
                } catch {}
            }
            for (const cand of candidates) {
                const pn = pnFromStoredMessage(cand);
                if (pn) {
                    cachePair(lidNum, digitsOnly(pn));
                    return pn;
                }
            }
        } catch {}
    }
    if (!isGroup) {
        for (const jid of [quotedChatJid, chatJid]) {
            if (jid && String(jid).endsWith('@s.whatsapp.net')) {
                const num = digitsOnly(jid);
                if (num && num.length >= 7 && num.length <= 15 && num !== lidNum) {
                    cachePair(lidNum, num);
                    return num + '@s.whatsapp.net';
                }
            }
        }
    }
    return rawJid;
}

function getDisplayJid(rawJid, participants) {
    if (!rawJid) return '';
    if (!String(rawJid).endsWith('@lid')) {
        const num = digitsOnly(rawJid);
        return num ? num + '@s.whatsapp.net' : rawJid;
    }
    return resolveJidFromLid(rawJid, participants) || rawJid;
}

function getDisplayTag(rawJid, participants) {
    const jid = getDisplayJid(rawJid, participants);
    const num = digitsOnly(jid);
    if (!num) return 'user';
    if (String(jid).endsWith('@lid') || (num.length > 15)) {
        return 'user';
    }
    return num;
}

export {
    resolveJidFromLid,
    resolveTargetJid,
    resolvePhoneNumber,
    resolveSenderJid,
    resolveQuotedJid,
    pnFromKey,
    pnFromStoredMessage,
    resolveSenderIdentifiers,
    pickBestJid,
    getDisplayJid,
    getDisplayTag,
    getParticipantPhone,
    getParticipantLidNum,
    readReverseMappingFromSession,
    cachePair,
    isPnUser,
    isLidUser,
    areJidsSameUser
};
