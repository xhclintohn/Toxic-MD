import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getCachedUsername, getUsername, normalizeUsername, extractUsernameToken, resolveUsernameToJid, findParticipant, participantPhone, cacheUsername } from './usernameResolver.js';
import { resolveQuotedJid, resolveSenderJid } from './lidResolver.js';

const digitsOf = (v) => String(v || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const isLidJid = (v) => typeof v === 'string' && (v.endsWith('@lid') || v.endsWith('@hosted.lid'));
const isPnJid = (v) => typeof v === 'string' && (v.endsWith('@s.whatsapp.net') || v.endsWith('@hosted'));
function cleanJid(v) {
    if (!v || typeof v !== 'string') return '';
    const c = v.replace(/:\d+@/, '@').trim();
    if (isLidJid(c) || isPnJid(c)) return c;
    return '';
}
function pnJidOf(num) {
    const n = digitsOf(num);
    return n && n.length >= 7 && n.length <= 15 ? n + '@s.whatsapp.net' : '';
}
function lidJidOf(num) {
    const n = digitsOf(num);
    return n ? n + '@lid' : '';
}
function withTimeout(promise, ms, label) {
    return Promise.race([
        Promise.resolve(promise),
        new Promise((_, rej) => setTimeout(() => rej(new Error((label || 'timeout') + '_timeout_' + ms + 'ms')), ms))
    ]);
}
const soft = (p, ms, label) => withTimeout(p, ms, label).catch(() => null);

function identityKeys(identity) {
    if (!identity) return [];
    const keys = [];
    if (identity.pn) keys.push(identity.pn);
    if (identity.lid) keys.push('lid:' + identity.lid);
    if (identity.username) keys.push('@' + identity.username);
    return [...new Set(keys)];
}
function parseListEntry(entry) {
    const raw = String(entry || '').trim();
    if (!raw) return {};
    if (raw.startsWith('@')) return { username: normalizeUsername(raw) };
    if (raw.startsWith('lid:')) return { lid: digitsOf(raw.slice(4)) };
    if (isLidJid(raw)) return { lid: digitsOf(raw) };
    const num = digitsOf(raw);
    if (num) return { pn: num };
    const uname = normalizeUsername(raw);
    return uname ? { username: uname } : {};
}
function identityMatchesList(list, identity) {
    if (!Array.isArray(list) || !identity) return false;
    return list.some(entry => {
        const e = parseListEntry(entry);
        if (e.pn && identity.pn && e.pn === identity.pn) return true;
        if (e.lid && identity.lid && e.lid === identity.lid) return true;
        if (e.username && identity.username && e.username === identity.username) return true;
        return false;
    });
}
function findListEntries(list, identity) {
    if (!Array.isArray(list) || !identity) return [];
    return list.filter(entry => identityMatchesList([entry], identity));
}

function buildIdentity(rawForms, source, participant) {
    const forms = [...new Set((rawForms || []).map(cleanJid).filter(Boolean))];
    let pn = '';
    let lid = '';
    for (const f of forms) {
        if (isLidJid(f) && !lid) lid = digitsOf(f);
        if (isPnJid(f) && !pn) pn = digitsOf(f);
    }
    if (pn && lid && pn === lid) pn = '';
    if (participant) {
        const pPhone = participantPhone(participant);
        if (!pn && pPhone && pPhone !== lid) pn = pPhone;
        const pId = cleanJid(participant.id || participant.jid || '');
        const pLid = cleanJid(participant.lid || '');
        if (!lid && isLidJid(pId)) lid = digitsOf(pId);
        if (!lid && isLidJid(pLid)) lid = digitsOf(pLid);
        if (pn && lid && pn === lid) pn = '';
    }
    const participantJid = participant ? cleanJid(participant.id || participant.jid || '') : '';
    const identity = {
        pnJid: pn ? pn + '@s.whatsapp.net' : '',
        pn: pn || '',
        lidJid: lid ? lid + '@lid' : '',
        lid: lid || '',
        username: '',
        display: '',
        label: '',
        source: source || '',
        participant: participant || null,
        participantJid: participantJid || '',
        resolvablePn: !!pn,
        rawForms: forms,
        jid: '',
        mentionJid: '',
        tag: ''
    };
    return finishIdentity(identity);
}
function finishIdentity(identity) {
    if (identity.pn && identity.lid && identity.pn === identity.lid) {
        identity.pn = '';
        identity.pnJid = '';
        identity.resolvablePn = false;
    }
    identity.pnJid = identity.pn ? identity.pn + '@s.whatsapp.net' : '';
    identity.lidJid = identity.lid ? identity.lid + '@lid' : '';
    identity.resolvablePn = !!identity.pn;
    identity.jid = identity.participantJid || identity.pnJid || identity.lidJid || '';
    identity.mentionJid = identity.participantJid || identity.lidJid || identity.pnJid || '';
    identity.tag = digitsOf(identity.mentionJid) || identity.username || '';
    identity.display = identity.username ? '@' + identity.username : (identity.pn ? '+' + identity.pn : (identity.lid ? identity.lid + '@lid' : 'Unknown'));
    identity.label = identity.username ? '@' + identity.username : '@' + (identity.tag || 'unknown');
    identity.storeKey = identityKeys(identity)[0] || '';
    return identity;
}

async function enrichIdentity(client, identity, options = {}) {
    if (!identity) return identity;
    const participants = options.participants || [];
    if (!identity.participant && participants.length) {
        const probe = identity.lidJid || identity.pnJid;
        if (probe) {
            const p = findParticipant(participants, probe);
            if (p) {
                const merged = buildIdentity([...identity.rawForms, p.id || p.jid || '', p.lid || ''], identity.source, p);
                merged.username = identity.username;
                Object.assign(identity, merged);
            }
        }
    }
    const lm = client?.signalRepository?.lidMapping;
    if (identity.lid && !identity.pn && lm?.getPNForLID) {
        const pn = cleanJid(await soft(lm.getPNForLID(identity.lidJid), 2500, 'get_pn_for_lid') || '');
        if (isPnJid(pn) && digitsOf(pn) !== identity.lid) identity.pn = digitsOf(pn);
    }
    if (identity.pn && !identity.lid && lm?.getLIDForPN) {
        const lid = cleanJid(await soft(lm.getLIDForPN(identity.pnJid), 2500, 'get_lid_for_pn') || '');
        if (isLidJid(lid)) identity.lid = digitsOf(lid);
    }
    if (!identity.username) {
        identity.username = getCachedUsername(identity.lidJid) || getCachedUsername(identity.pnJid) || getCachedUsername(identity.participantJid) || '';
        if (!identity.username && identity.participant) {
            identity.username = normalizeUsername(identity.participant.username || identity.participant.userName || '') || '';
        }
    }
    if (!identity.username && client && (identity.lidJid || identity.pnJid) && options.lookupUsername !== false) {
        const info = await soft(getUsername(client, identity.lidJid || identity.pnJid), 3000, 'get_username');
        if (info?.username) identity.username = normalizeUsername(info.username) || '';
    }
    if (identity.lid && !identity.pn && client && typeof client.onWhatsApp === 'function' && options.probePn !== false) {
        const res = await soft(client.onWhatsApp(identity.lidJid), 3000, 'onwhatsapp_lid');
        const entry = Array.isArray(res) ? res[0] : null;
        const pn = cleanJid(entry?.jid || '');
        
        if (isPnJid(pn) && digitsOf(pn) !== identity.lid) {
            identity.pn = digitsOf(pn);
            try { await soft(lm?.storeLIDPNMappings?.([{ pn: identity.pnJid || pn, lid: identity.lidJid }]), 2000, 'store_mapping'); } catch {}
        }
    }
    if (identity.username && !identity.pn && client && typeof client.findUserByUsername === 'function' && options.probePn !== false) {
        const found = await soft(client.findUserByUsername(identity.username), 3000, 'find_user_by_username');
        const foundJid = cleanJid(found?.jid || found?.id || '');
        
        if (isPnJid(foundJid) && digitsOf(foundJid) !== identity.lid) identity.pn = digitsOf(foundJid);
        if (!identity.lid && isLidJid(foundJid)) identity.lid = digitsOf(foundJid);
    }
    if (identity.username) {
        if (identity.lidJid) cacheUsername(identity.lidJid, identity.username);
        if (identity.pnJid) cacheUsername(identity.pnJid, identity.username);
    }
    return finishIdentity(identity);
}

async function identityFromJid(client, raw, options = {}) {
    const forms = Array.isArray(raw) ? raw : [raw];
    const participant = options.participants?.length ? findParticipant(options.participants, forms.find(cleanJid) || '') : null;
    const identity = buildIdentity(forms, options.source || 'jid', participant);
    if (options.username) identity.username = normalizeUsername(options.username) || '';
    return enrichIdentity(client, identity, options);
}

function participantIdentity(participant, username) {
    if (!participant) return buildIdentity([], 'participant', null);
    if (typeof participant === 'string') {
        const identity = buildIdentity([participant], 'participant', null);
        identity.username = normalizeUsername(username || '') || getCachedUsername(identity.lidJid) || getCachedUsername(identity.pnJid) || '';
        return finishIdentity(identity);
    }
    const forms = [participant.id, participant.jid, participant.participant, participant.lid, participant.phoneNumber, participant.phone_number, participant.pn];
    const identity = buildIdentity(forms, 'participant', participant);
    identity.username = normalizeUsername(username || participant.username || participant.userName || '') || getCachedUsername(identity.lidJid) || getCachedUsername(identity.pnJid) || getCachedUsername(identity.participantJid) || '';
    return finishIdentity(identity);
}
function matchesIdentity(a, b) {
    if (!a || !b) return false;
    if (a.pn && b.pn && a.pn === b.pn) return true;
    if (a.lid && b.lid && a.lid === b.lid) return true;
    if (a.username && b.username && a.username === b.username) return true;
    return false;
}
function findParticipantIdentity(participants, identity) {
    if (!Array.isArray(participants) || !identity) return null;
    for (const p of participants) {
        const pi = participantIdentity(p);
        if (matchesIdentity(pi, identity)) return pi;
    }
    return null;
}
function isAdminIdentity(participants, identity) {
    const pi = findParticipantIdentity(participants, identity);
    return !!(pi?.participant && (pi.participant.admin === 'admin' || pi.participant.admin === 'superadmin'));
}
function senderIdentity(m, participants) {
    const isGroup = String(m?.chat || m?.key?.remoteJid || '').endsWith('@g.us');
    const forms = [
        ...(Array.isArray(m?._senderForms) ? m._senderForms : []),
        m?.sender,
        m?.key?.participant,
        m?.key?.participantAlt,
        ...(isGroup ? [] : [m?.key?.remoteJidAlt, m?.key?.remoteJid])
    ];
    let identity = buildIdentity(forms, 'sender', null);
    identity.username = normalizeUsername(m?.senderUsername || m?.key?.participantUsername || m?.key?.remoteJidUsername || '') || getCachedUsername(identity.lidJid) || getCachedUsername(identity.pnJid) || '';
    identity = finishIdentity(identity);
    const parts = participants || m?.metadata?.participants || m?.groupMetadata?.participants || [];
    if (parts.length) {
        const pi = findParticipantIdentity(parts, identity);
        if (pi) {
            const merged = buildIdentity([...forms, pi.participantJid, pi.lidJid, pi.pnJid], 'sender', pi.participant);
            merged.username = identity.username || pi.username;
            identity = finishIdentity(merged);
        }
    }
    return identity;
}

async function resolveTargetIdentity(client, context = {}, options = {}) {
    const m = options.m || context.m || {};
    const chat = options.chat || m.chat || '';
    let participants = options.participants || context.participants || context.groupMetadata?.participants || m.metadata?.participants || [];
    if ((!participants || participants.length === 0) && chat.endsWith('@g.us') && client && options.fetchParticipants !== false) {
        try {
            const meta = await soft(client.groupMetadata(chat), 5000, 'group_metadata');
            participants = meta?.participants || [];
        } catch { participants = []; }
    }
    const text = options.text !== undefined ? options.text : (context.text || (Array.isArray(context.args) ? context.args.join(' ') : ''));
    const quotedSender = m.quoted?.sender || m.quoted?.participant || m.msg?.contextInfo?.participant || '';
    const hasQuoted = !!(m.quoted || m.msg?.contextInfo?.quotedMessage);
    let identity = null;
    let source = '';

    if (hasQuoted) {
        source = 'quoted';
        if (!quotedSender) {
            
            return null;
        }
        let forms = [quotedSender];
        if (isLidJid(quotedSender)) {
            const resolved = await soft(resolveQuotedJid(quotedSender, { chatJid: chat, quotedChatJid: m.quoted?.chat, quotedId: m.quoted?.id, isGroup: !!m.isGroup, client, store: context.store || options.store }), 3000, 'resolve_quoted');
            
            if (cleanJid(resolved || '')) forms = [quotedSender, resolved];
            const viaSender = await soft(resolveSenderJid(quotedSender, chat, client), 3000, 'resolve_sender');
            if (cleanJid(viaSender || '') && digitsOf(viaSender) !== digitsOf(quotedSender)) forms.push(viaSender);
        }
        identity = buildIdentity(forms, source, participants.length ? findParticipant(participants, quotedSender) : null);
    } else if (Array.isArray(m.mentionedJid) && m.mentionedJid.length > 0 && cleanJid(m.mentionedJid[0])) {
        source = 'mention';
        identity = buildIdentity([m.mentionedJid[0]], source, participants.length ? findParticipant(participants, m.mentionedJid[0]) : null);
    } else if (text) {
        const rawText = String(text).trim();
        const lidToken = rawText.split(/\s+/).find(t => t.includes('@lid'));
        const pnToken = rawText.split(/\s+/).find(t => t.includes('@s.whatsapp.net') || t.includes('@hosted'));
        const username = extractUsernameToken(rawText);
        const numToken = rawText.split(/\s+/).map(t => digitsOf(t)).find(n => n.length >= 7 && n.length <= 15);
        if (lidToken) {
            source = 'text_lid';
            identity = buildIdentity([lidToken.replace(/[^0-9@.a-z]/gi, '')], source, participants.length ? findParticipant(participants, lidToken) : null);
        } else if (pnToken) {
            source = 'text_jid';
            identity = buildIdentity([pnToken.replace(/[^0-9@.a-z]/gi, '')], source, participants.length ? findParticipant(participants, pnToken) : null);
        } else if (username && !/^\d+$/.test(rawText.replace(/^@/, ''))) {
            source = 'username';
            const resolved = await soft(resolveUsernameToJid(client, username, { participants, chat }), 6000, 'resolve_username');
            
            if (cleanJid(resolved || '')) {
                identity = buildIdentity([resolved], source, participants.length ? findParticipant(participants, resolved) : null);
                identity.username = username;
            } else if (options.allowUsernameOnly) {
                identity = buildIdentity([], source, null);
                identity.username = username;
            } else {
                return null;
            }
        } else if (numToken) {
            source = 'number';
            identity = buildIdentity([pnJidOf(numToken)], source, participants.length ? findParticipant(participants, pnJidOf(numToken)) : null);
        }
    }

    if (!identity && options.allowSelfFallback) {
        source = 'self';
        identity = senderIdentity(m);
    }
    if (!identity) return null;
    identity = await enrichIdentity(client, identity, { ...options, participants });
    
    return identity;
}

const LOCAL_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'antidm-local.json');
let _localCache = null;
function loadLocalBlocks() {
    if (_localCache) return _localCache;
    try { _localCache = JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf8')); } catch { _localCache = {}; }
    if (!_localCache || typeof _localCache !== 'object') _localCache = {};
    return _localCache;
}
function saveLocalBlocks() {
    try {
        fs.mkdirSync(path.dirname(LOCAL_FILE), { recursive: true });
        fs.writeFileSync(LOCAL_FILE + '.tmp', JSON.stringify(loadLocalBlocks(), null, 2));
        fs.renameSync(LOCAL_FILE + '.tmp', LOCAL_FILE);
    } catch (e) {  }
}
function localBlockEntry(identity) {
    const store = loadLocalBlocks();
    const lidJid = identity?.lidJid || '';
    if (lidJid && store[lidJid]) return store[lidJid];
    if (identity?.username) {
        for (const entry of Object.values(store)) if (entry?.username === identity.username) return entry;
        if (store['@' + identity.username]) return store['@' + identity.username];
    }
    if (identity?.pn && store[identity.pn]) return store[identity.pn];
    return null;
}
function addLocalBlock(identity, chat) {
    const store = loadLocalBlocks();
    const key = identity.lidJid || (identity.username ? '@' + identity.username : identity.pn);
    if (!key) return null;
    store[key] = { lid: identity.lidJid || '', username: identity.username || '', pn: identity.pn || '', chat: chat || '', at: Date.now() };
    saveLocalBlocks();
    
    return store[key];
}
function removeLocalBlock(identity) {
    const store = loadLocalBlocks();
    let removed = 0;
    for (const [key, entry] of Object.entries(store)) {
        const hit = (identity.lidJid && (key === identity.lidJid || entry?.lid === identity.lidJid))
            || (identity.username && (key === '@' + identity.username || entry?.username === identity.username))
            || (identity.pn && (key === identity.pn || entry?.pn === identity.pn));
        if (hit) { delete store[key]; removed++; }
    }
    if (removed) saveLocalBlocks();
    
    return removed;
}
async function muteArchiveChat(client, chat, m) {
    if (!chat || typeof client?.chatModify !== 'function') return;
    const lastMessages = m?.key ? [{ key: m.key, messageTimestamp: m.messageTimestamp || Math.floor(Date.now() / 1000) }] : [];
    try { await withTimeout(client.chatModify({ mute: Date.now() + 365 * 24 * 60 * 60 * 1000 }, chat), 5000, 'chat_mute');  }
    catch (e) {  }
    try { await withTimeout(client.chatModify({ archive: true, lastMessages }, chat), 5000, 'chat_archive');  }
    catch (e) {  }
}
async function verifyBlocked(client, identity) {
    if (typeof client?.fetchBlocklist !== 'function') return null;
    try {
        const list = await withTimeout(client.fetchBlocklist(), 5000, 'fetch_blocklist');
        const nums = new Set((Array.isArray(list) ? list : []).map(j => digitsOf(j)));
        const hit = (identity.pn && nums.has(identity.pn)) || (identity.lid && nums.has(identity.lid));
        
        return !!hit;
    } catch (e) {
        
        return null;
    }
}
async function usernameBlockVariants(client, identity, action) {
    const lid = identity.lidJid;
    if (!lid || typeof client?.query !== 'function') return '';
    const variants = [
        { name: 'item_jid_lid_pn_jid_lid', node: { tag: 'iq', attrs: { xmlns: 'blocklist', to: 's.whatsapp.net', type: 'set' }, content: [{ tag: 'item', attrs: { action, jid: lid, pn_jid: lid } }] } },
        { name: 'interop_blocklist_item_jid_lid', node: { tag: 'iq', attrs: { xmlns: 'w:interop', to: 's.whatsapp.net', type: 'set' }, content: [{ tag: 'blocklist', attrs: {}, content: [{ tag: 'item', attrs: { action, jid: lid } }] }] } }
    ];
    for (const variant of variants) {
        try {
            await withTimeout(client.query(variant.node), 3000, 'username_block_' + variant.name);
            const verified = await verifyBlocked(client, identity);
            const ok = action === 'block' ? verified === true : verified === false;
            
            if (ok) return variant.name;
        } catch (e) {
            
        }
    }
    return '';
}
async function blockIdentity(client, identity, options = {}) {
    if (!client || !identity) return { ok: false, layer: 'none' };
    if (identity.pn && typeof client.updateBlockStatus === 'function') {
        try {
            await withTimeout(client.updateBlockStatus(identity.pnJid, 'block'), 8000, 'update_block_status');
            const verified = await verifyBlocked(client, identity);
            
            if (verified !== false) return { ok: true, layer: 'server_blocklist' };
        } catch (e) {
            
        }
    }
    if (identity.lid) {
        const variant = await usernameBlockVariants(client, identity, 'block');
        if (variant) return { ok: true, layer: 'server_blocklist_username_variant', variant };
    }
    if (options.skipLocal) return { ok: false, layer: 'none' };
    addLocalBlock(identity, options.chat || '');
    if (options.chat && !String(options.chat).endsWith('@g.us')) await muteArchiveChat(client, options.chat, options.m);
    return { ok: true, layer: 'local_blocklist' };
}
async function unblockIdentity(client, identity) {
    if (!client || !identity) return { ok: false, layer: 'none' };
    let serverOk = false;
    if (identity.pn && typeof client.updateBlockStatus === 'function') {
        try {
            await withTimeout(client.updateBlockStatus(identity.pnJid, 'unblock'), 8000, 'update_block_status');
            serverOk = true;
        } catch (e) {
            
        }
    }
    if (identity.lid && !serverOk) {
        const variant = await usernameBlockVariants(client, identity, 'unblock');
        if (variant) serverOk = true;
    }
    const removedLocal = removeLocalBlock(identity);
    return { ok: serverOk || removedLocal > 0, layer: serverOk ? 'server_blocklist' : (removedLocal ? 'local_blocklist' : 'none'), removedLocal };
}
function _resetLocalBlocksForTests() { _localCache = {}; }

export {
    resolveTargetIdentity,
    identityFromJid,
    senderIdentity,
    participantIdentity,
    matchesIdentity,
    findParticipantIdentity,
    isAdminIdentity,
    buildIdentity,
    finishIdentity,
    enrichIdentity,
    identityKeys,
    identityMatchesList,
    findListEntries,
    parseListEntry,
    blockIdentity,
    unblockIdentity,
    localBlockEntry,
    addLocalBlock,
    removeLocalBlock,
    loadLocalBlocks,
    muteArchiveChat,
    verifyBlocked,
    digitsOf,
    cleanJid,
    isLidJid,
    isPnJid,
    _resetLocalBlocksForTests
};
