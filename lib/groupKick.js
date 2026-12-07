import { getSudoUsers } from '../database/config.js';

const DEV_NUMBER = '254114885159';
const KICK_BATCH = 50;
const KICK_DELAY_MS = 600;

const digitsOf = (value) => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function getSkipNums(client, senderJid) {
    const skip = new Set();
    const add = (v) => { const n = digitsOf(v); if (n) skip.add(n); };
    add(client?.user?.id);
    add(client?.user?.lid);
    add(senderJid);
    add(DEV_NUMBER);
    try {
        const sudos = await getSudoUsers();
        for (const s of sudos || []) add(s);
    } catch {}
    return skip;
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

export { DEV_NUMBER, KICK_BATCH, KICK_DELAY_MS, digitsOf, getSkipNums, bulkRemove };
