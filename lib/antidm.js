const DEV_NUMBER = '254114885159';
const DEV_USERNAME = 'xhclinton';
const BLOCKED_CAP = 500;
const RETRY_COOLDOWN_MS = 30 * 1000;
const _blocked = new Map();
const _inFlight = new Set();
const digitsOf = (jid) => String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const isOn = (v) => v === true || v === 1 || v === '1' || v === 'true' || v === 'on';
function cleanJid(jid) {
    if (!jid || typeof jid !== 'string') return '';
    const clean = jid.replace(/:\d+@/, '@').trim();
    if (clean.endsWith('@s.whatsapp.net') || clean.endsWith('@lid') || clean.endsWith('@hosted') || clean.endsWith('@hosted.lid')) return clean;
    return '';
}
function candidateJids(m) {
    const raw = [m?.key?.remoteJidAlt, m?.key?.participantAlt, m?.sender, m?.key?.participant, m?.key?.remoteJid, m?.chat];
    const seen = new Set(); const out = [];
    for (const jid of raw) { const c = cleanJid(jid); if (!c || seen.has(c)) continue; seen.add(c); out.push(c); }
    return out;
}
function senderUsername(m) {
    const raw = m?.senderUsername || m?.key?.participantUsername || m?.key?.remoteJidUsername || m?.key?.username || '';
    return String(raw || '').trim().replace(/^@+/, '').toLowerCase();
}
async function primeMapping(client, pnJid, lidJid) {
    const repo = client?.signalRepository?.lidMapping;
    try { if (repo?.storeLIDPNMappings && pnJid && lidJid) await repo.storeLIDPNMappings([{ pn: pnJid, lid: lidJid }]).catch(() => {}); } catch {}
    try {
        if (pnJid && typeof client.onWhatsApp === 'function') {
            const res = await client.onWhatsApp(pnJid).catch(() => null);
            const entry = Array.isArray(res) ? res[0] : null;
            const lid = cleanJid(entry?.lid || '');
            const pn = cleanJid(entry?.jid || '') || pnJid;
            if (lid && repo?.storeLIDPNMappings) await repo.storeLIDPNMappings([{ pn, lid }]).catch(() => {});
            return lid || '';
        }
    } catch {}
    return '';
}
async function tryBlock(client, targets) {
    let lastErr = null;
    for (const target of targets) {
        try { await client.updateBlockStatus(target, 'block'); return target; }
        catch (e) { lastErr = e; console.log('[ANTIDM] block ' + target + ' failed:', e?.message || e); }
    }
    if (lastErr) throw lastErr;
    return '';
}
async function handleAntiDm({ client, m, settings, sudoUsers, botNumber, exemptSender } = {}) {
    try {
        if (!client || !m || !isOn(settings?.antidm)) return false;
        const chat = String(m.chat || m.key?.remoteJid || '');
        if (chat.endsWith('@g.us') || chat === 'status@broadcast' || chat.endsWith('@newsletter') || chat.endsWith('@broadcast')) return false;
        if (m.key?.fromMe === true || m.fromMe === true) return false;
        if (exemptSender) return false;
        if (typeof client.updateBlockStatus !== 'function') { console.log('[ANTIDM] updateBlockStatus missing'); return false; }
        let candidates = candidateJids(m);
        const uname = senderUsername(m);
        if (uname === DEV_USERNAME) return false;
        if (!candidates.length && uname) {
            try {
                const { resolveUsernameToJid } = await import('./usernameResolver.js');
                const resolved = cleanJid(await resolveUsernameToJid(client, uname, { chat }).catch(() => null));
                if (resolved) candidates = [resolved];
            } catch {}
        }
        if (!candidates.length) { console.log('[ANTIDM] no blockable JID', JSON.stringify({ chat, sender: m.sender || '', username: uname })); return false; }
        const exemptNums = new Set([DEV_NUMBER]);
        const envOwner = (process.env.OWNER_NUMBER || '').replace(/\D/g, '');
        if (envOwner) exemptNums.add(envOwner.slice(-12));
        const botNum = digitsOf(botNumber || client.user?.id);
        if (botNum) exemptNums.add(botNum);
        for (const s of sudoUsers || []) { const n = digitsOf(String(s)); if (n) exemptNums.add(n); }
        const botLidNum = digitsOf(client.user?.lid);
        for (const jid of candidates) {
            const num = digitsOf(jid); if (!num) continue;
            if ((jid.endsWith('@s.whatsapp.net') || jid.endsWith('@hosted')) && exemptNums.has(num)) return false;
            if ((jid.endsWith('@lid') || jid.endsWith('@hosted.lid')) && botLidNum && num === botLidNum) return false;
        }
        const pn = candidates.find(j => j.endsWith('@s.whatsapp.net') || j.endsWith('@hosted')) || '';
        const lid = candidates.find(j => j.endsWith('@lid') || j.endsWith('@hosted.lid')) || '';
        const key = pn || lid || candidates[0];
        const last = _blocked.get(key);
        if (last && last.done) return true;
        if (last && Date.now() - last.at < RETRY_COOLDOWN_MS) return true;
        if (_inFlight.has(key)) return true;
        _inFlight.add(key);
        try {
            if (pn && lid) await primeMapping(client, pn, lid);
            const targets = [...new Set([pn, lid, ...candidates].filter(Boolean))];
            let blocked = '';
            try { blocked = await tryBlock(client, targets); }
            catch (firstErr) {
                const primedLid = pn ? await primeMapping(client, pn, lid) : '';
                blocked = await tryBlock(client, [...new Set([primedLid, pn, lid].filter(Boolean))]);
            }
            _blocked.set(key, { done: true, at: Date.now() });
            console.log('[ANTIDM] Blocked ' + (blocked || key) + (uname ? ' (@' + uname + ')' : '') + ' for private message');
        } catch (e) {
            _blocked.set(key, { done: false, at: Date.now() });
            console.log('[ANTIDM] block failed, retry next message:', e?.message || e);
        } finally {
            _inFlight.delete(key);
            while (_blocked.size > BLOCKED_CAP) _blocked.delete(_blocked.keys().next().value);
        }
        return true;
    } catch (e) { console.log('[ANTIDM]:', e?.message || e); return false; }
}
function _resetAntiDmForTests() { _blocked.clear(); _inFlight.clear(); }
export { handleAntiDm, _resetAntiDmForTests };
