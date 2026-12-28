import { getSudoUsers } from '../database/config.js';
import { identityKeys, identityMatchesList } from './targetResolver.js';

const DEV_NUMBER = '254114885159';
const KICK_BATCH = 50;
const KICK_DELAY_MS = 600;

const digitsOf = (value) => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function listEntryOf(value) {
    if (!value || typeof value === 'object') return '';
    const raw = String(value).trim();
    if (!raw) return '';
    if (raw.startsWith('@')) return '@' + raw.slice(1).toLowerCase();
    if (raw.startsWith('lid:')) {
        const n = digitsOf(raw.slice(4));
        return n ? 'lid:' + n : '';
    }
    if (raw.endsWith('@lid') || raw.endsWith('@hosted.lid')) {
        const n = digitsOf(raw);
        return n ? 'lid:' + n : '';
    }
    const bare = raw.replace(/@(s\.whatsapp\.net|hosted|c\.us)$/, '');
    const n = digitsOf(raw);
    if (n && /^\+?[\d\s\-()]+$/.test(bare)) return n;
    if (raw.includes('@')) return n || '';
    return '@' + raw.toLowerCase();
}

function addIdentityEntries(skip, value) {
    if (!value) return;
    if (Array.isArray(value)) {
        for (const v of value) addIdentityEntries(skip, v);
        return;
    }
    if (typeof value === 'object') {
        for (const key of identityKeys(value)) skip.add(key);
        if (value.pn) skip.add(String(value.pn));
        if (value.lid) skip.add('lid:' + value.lid);
        if (value.username) skip.add('@' + String(value.username).replace(/^@/, '').toLowerCase());
        return;
    }
    const entry = listEntryOf(value);
    if (entry) skip.add(entry);
}

async function getSkipNums(client, sender) {
    const skip = new Set();
    const botPn = digitsOf(client?.user?.id);
    const botLid = digitsOf(client?.user?.lid);
    if (botPn) skip.add(botPn);
    if (botLid) skip.add('lid:' + botLid);
    const botUsername = client?.user?.username || client?.user?.userName || '';
    if (botUsername) skip.add('@' + String(botUsername).replace(/^@/, '').toLowerCase());
    addIdentityEntries(skip, sender);
    skip.add(DEV_NUMBER);
    try {
        const sudos = await getSudoUsers();
        for (const s of sudos || []) addIdentityEntries(skip, s);
    } catch {}
    return skip;
}

function isSkippedIdentity(skip, identity) {
    if (!skip || !identity) return false;
    return identityMatchesList([...skip], identity);
}

async function bulkRemove(client, chatJid, targets) {
    let removed = 0;
    let failed = 0;
    for (let i = 0; i < (targets || []).length; i += KICK_BATCH) {
        const batch = targets.slice(i, i + KICK_BATCH);
        try {
            const res = await client.groupParticipantsUpdate(chatJid, batch, 'remove');
            if (Array.isArray(res)) {
                for (const entry of res) {
                    const status = String(entry?.status ?? entry?.code ?? '200');
                    if (status === '200') removed++;
                    else failed++;
                }
            } else {
                removed += batch.length;
            }
        } catch {
            failed += batch.length;
        }
        if (i + KICK_BATCH < targets.length) await sleep(KICK_DELAY_MS);
    }
    return { removed, failed };
}

export { DEV_NUMBER, KICK_BATCH, KICK_DELAY_MS, digitsOf, listEntryOf, getSkipNums, isSkippedIdentity, bulkRemove };
