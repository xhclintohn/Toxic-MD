const DEV_NUMBER = '254114885159';
const BLOCKED_CAP = 500;
const RETRY_COOLDOWN_MS = 10 * 60 * 1000;

const _blocked = new Map();
const _inFlight = new Set();

const digitsOf = (jid) => String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');

const isOn = (value) => value === true || value === 1 || value === '1' || value === 'true';

function candidateJids(m) {
    const raw = [
        m?.sender,
        m?.key?.remoteJidAlt,
        m?.key?.participantAlt,
        m?.key?.remoteJid,
        m?.key?.participant,
        m?.chat
    ];
    const seen = new Set();
    const out = [];
    for (const jid of raw) {
        if (!jid || typeof jid !== 'string') continue;
        const clean = jid.split(':')[0].includes('@') ? jid.replace(/:\d+@/, '@') : jid;
        if (!clean.endsWith('@s.whatsapp.net') && !clean.endsWith('@lid')) continue;
        if (seen.has(clean)) continue;
        seen.add(clean);
        out.push(clean);
    }
    return out;
}

function hasRealContent(m) {
    const keys = Object.keys(m?.message || {});
    if (!keys.length) return !!(m?.text || m?.body);
    const noise = new Set(['protocolMessage', 'senderKeyDistributionMessage', 'messageContextInfo']);
    return keys.some(k => !noise.has(k));
}

async function handleAntiDm({ client, m, settings, sudoUsers, botNumber, exemptSender } = {}) {
    try {
        if (!client || !m || !isOn(settings?.antidm)) return false;
        const chat = String(m.chat || m.key?.remoteJid || '');
        if (!chat.endsWith('@s.whatsapp.net') && !chat.endsWith('@lid')) return false;
        if (m.key?.fromMe === true || m.fromMe === true) return false;
        if (m.message?.deviceSentMessage) return false;
        if (exemptSender) return false;
        if (!hasRealContent(m)) return false;
        if (typeof client.updateBlockStatus !== 'function') return false;

        const candidates = candidateJids(m);
        if (!candidates.length) return false;

        const exemptNums = new Set([DEV_NUMBER]);
        const envOwner = (process.env.OWNER_NUMBER || '').replace(/\D/g, '').slice(-12);
        if (envOwner) exemptNums.add(envOwner);
        const botNum = digitsOf(botNumber || client.user?.id);
        if (botNum) exemptNums.add(botNum);
        for (const s of sudoUsers || []) {
            const n = digitsOf(String(s));
            if (n) exemptNums.add(n);
        }
        const botLidNum = digitsOf(client.user?.lid);

        for (const jid of candidates) {
            const num = digitsOf(jid);
            if (!num) continue;
            if (jid.endsWith('@s.whatsapp.net') && exemptNums.has(num)) return false;
            if (jid.endsWith('@lid') && botLidNum && num === botLidNum) return false;
        }

        const target = candidates.find(j => j.endsWith('@s.whatsapp.net')) || candidates[0];
        const key = target;
        const last = _blocked.get(key);
        if (last && (last.done || Date.now() - last.at < RETRY_COOLDOWN_MS)) return true;
        if (_inFlight.has(key)) return true;

        _inFlight.add(key);
        try {
            await client.updateBlockStatus(target, 'block');
            _blocked.set(key, { done: true, at: Date.now() });
            console.log(`🚫 [ANTIDM] Blocked ${target} for private message`);
        } catch (e) {
            _blocked.set(key, { done: false, at: Date.now() });
            console.log('❌ [ANTIDM]:', e?.message || e);
        } finally {
            _inFlight.delete(key);
            while (_blocked.size > BLOCKED_CAP) _blocked.delete(_blocked.keys().next().value);
        }
        return true;
    } catch (e) {
        console.log('❌ [ANTIDM]:', e?.message || e);
        return false;
    }
}

function _resetAntiDmForTests() {
    _blocked.clear();
    _inFlight.clear();
}

export { handleAntiDm, _resetAntiDmForTests };
