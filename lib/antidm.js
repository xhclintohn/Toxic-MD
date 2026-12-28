import { buildIdentity, finishIdentity, identityMatchesList, blockIdentity, localBlockEntry, addLocalBlock, muteArchiveChat } from './targetResolver.js';
import { getCachedUsername, getUsername, resolveUsernameToJid } from './usernameResolver.js';
const DEV_NUMBER = '254114885159';
const DEV_USERNAME = 'xhclinton';
const BLOCKED_CAP = 500;
const RETRY_COOLDOWN_MS = 30 * 1000;
const _blocked = new Map();
const _inFlight = new Set();
const digitsOf = (jid) => String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const isOn = (v) => v === true || v === 1 || v === '1' || v === 'true' || v === 'on';
function withTimeout(promise, ms, label) {
    return Promise.race([
        Promise.resolve(promise),
        new Promise((_, rej) => setTimeout(() => rej(new Error(label + '_timeout_' + ms + 'ms')), ms))
    ]);
}
const soft = (p, ms, label) => withTimeout(p, ms, label).catch(() => null);
function cleanJid(jid) {
    if (!jid || typeof jid !== 'string') return '';
    const clean = jid.replace(/:\d+@/, '@').trim();
    if (clean.endsWith('@s.whatsapp.net') || clean.endsWith('@lid') || clean.endsWith('@hosted') || clean.endsWith('@hosted.lid')) return clean;
    return '';
}
function candidateJids(m) {
    const raw = [m?.key?.remoteJidAlt, m?.key?.participantAlt, m?.sender, m?.key?.participant, m?.key?.remoteJid, m?.chat, ...(Array.isArray(m?._senderForms) ? m._senderForms : [])];
    const seen = new Set(); const out = [];
    for (const jid of raw) { const c = cleanJid(jid); if (!c || seen.has(c)) continue; seen.add(c); out.push(c); }
    return out;
}
function senderUsername(m) {
    const raw = m?.senderUsername || m?.key?.participantUsername || m?.key?.remoteJidUsername || m?.key?.username || '';
    return String(raw || '').trim().replace(/^@+/, '').toLowerCase();
}
async function learnPnForLid(client, lidJid, username) {
    const lm = client?.signalRepository?.lidMapping;
    const pn = cleanJid(await soft(lm?.getPNForLID?.(lidJid), 2500, 'get_pn_for_lid') || '');
    if (pn.endsWith('@s.whatsapp.net') && digitsOf(pn) !== digitsOf(lidJid)) return pn;
    if (typeof client?.onWhatsApp === 'function') {
        const res = await soft(client.onWhatsApp(lidJid), 3000, 'onwhatsapp_lid');
        const entry = Array.isArray(res) ? res[0] : null;
        
        const clean = cleanJid(entry?.jid || '');
        if (clean.endsWith('@s.whatsapp.net') && digitsOf(clean) !== digitsOf(lidJid)) return clean;
    }
    if (username && typeof client?.findUserByUsername === 'function') {
        const found = await soft(client.findUserByUsername(username), 3000, 'find_user_by_username');
        const foundJid = cleanJid(found?.jid || found?.id || '');
        
        if (foundJid.endsWith('@s.whatsapp.net') && digitsOf(foundJid) !== digitsOf(lidJid)) return foundJid;
    }
    return '';
}
async function handleAntiDm({ client, m, settings, sudoUsers, botNumber, exemptSender } = {}) {
    try {
        const chat = String(m?.chat || m?.key?.remoteJid || '');
        
        if (!client || !m || !isOn(settings?.antidm)) {  return false; }
        if (chat.endsWith('@g.us') || chat === 'status@broadcast' || chat.endsWith('@newsletter') || chat.endsWith('@broadcast')) return false;
        if (m.key?.fromMe === true || m.fromMe === true) return false;
        if (exemptSender) {  return false; }
        const candidates = candidateJids(m);
        const identity = buildIdentity(candidates, 'antidm', null);
        identity.username = senderUsername(m) || getCachedUsername(identity.lidJid) || getCachedUsername(identity.pnJid) || '';
        
        if (!identity.username && candidates.length) {
            const info = await soft(getUsername(client, identity.lidJid || identity.pnJid || candidates[0]), 3000, 'get_username');
            identity.username = String(info?.username || '').toLowerCase();
            if (identity.username) m.senderUsername = identity.username;
            
        }
        if (identity.username === DEV_USERNAME) return false;
        if (identity.username && !identity.pn) {
            const resolved = cleanJid(await soft(resolveUsernameToJid(client, identity.username, { chat }), 5000, 'resolve_username') || '');
            
            if (resolved.endsWith('@s.whatsapp.net') && digitsOf(resolved) !== identity.lid) identity.pn = digitsOf(resolved);
            if (!identity.lid && resolved.endsWith('@lid')) identity.lid = digitsOf(resolved);
            finishIdentity(identity);
        }
        if (!identity.pn && !identity.lid && !identity.username) return false;
        const botNum = digitsOf(botNumber || client.user?.id);
        const botLid = digitsOf(client.user?.lid);
        const botUsername = String(client.user?.username || '').trim().replace(/^@+/, '').toLowerCase();
        if (identity.pn === DEV_NUMBER || (botNum && identity.pn === botNum) || (botLid && identity.lid === botLid) || (botUsername && identity.username === botUsername)) return false;
        if (identityMatchesList(sudoUsers || [], identity)) {  return false; }
        const key = identity.lidJid || identity.pnJid || ('@' + identity.username);
        if (localBlockEntry(identity)) {  return true; }
        const last = _blocked.get(key);
        if (last?.done) {  return true; }
        if (last && Date.now() - last.at < RETRY_COOLDOWN_MS) {  return true; }
        if (_inFlight.has(key)) return true;
        _inFlight.add(key);
        try {
            
            let result = await blockIdentity(client, identity, { chat, m, skipLocal: !identity.pn && !!identity.lid });
            if (!result.ok && !identity.pn && identity.lid) {
                const learned = await learnPnForLid(client, identity.lidJid, identity.username);
                
                if (learned) {
                    identity.pn = digitsOf(learned);
                    finishIdentity(identity);
                    result = await blockIdentity(client, identity, { chat, m, skipLocal: true });
                    if (result.ok) result.layer = 'server_blocklist_learned_pn';
                }
                if (!result.ok) {
                    addLocalBlock(identity, chat);
                    await muteArchiveChat(client, chat, m);
                    result = { ok: true, layer: 'local_blocklist' };
                }
            }
            _blocked.set(key, { done: true, at: Date.now(), layer: result.layer });
            
        } catch (e) {
            _blocked.set(key, { done: false, at: Date.now() });
            
        } finally {
            _inFlight.delete(key);
            while (_blocked.size > BLOCKED_CAP) _blocked.delete(_blocked.keys().next().value);
        }
        return true;
    } catch (e) {
        
        return false;
    }
}
function _resetAntiDmForTests() { _blocked.clear(); _inFlight.clear(); }
export { handleAntiDm, _resetAntiDmForTests };
