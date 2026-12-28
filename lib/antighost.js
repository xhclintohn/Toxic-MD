import { getGroupSettings, updateGroupSetting, listAntighostGroups } from '../database/config.js';
import { getAntighostGroup, clearAntighostGroup, pruneAntighostGroups, flushAntighost, computeInactive, chunk, fmtAgo, DAY_MS } from './antighostStore.js';
import { getSkipNums, isSkippedIdentity, bulkRemove } from './groupKick.js';
import { participantIdentity } from './targetResolver.js';
import { primeGroupUsernames } from './usernameResolver.js';

const SWEEP_EVERY_MS = 30 * 60 * 1000;
const SWEEP_FIRST_MS = 5 * 60 * 1000;

const BOX = (title, lines) => {
    const body = (Array.isArray(lines) ? lines : [lines]).map(l => `│ ${l}`).join('\n');
    return `╭─❏ 「 ${title} 」\n${body}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
};

async function runAntighostCycle(client, groupJid, opts) {
    const days = (opts && opts.days) || 7;
    const mode = (opts && opts.mode) || 'report';
    const senderJid = (opts && opts.senderJid) || null;
    const meta = await client.groupMetadata(groupJid);
    const participants = meta?.participants || [];
    await primeGroupUsernames(client, meta, { chat: groupJid }).catch(() => {});
    const entry = getAntighostGroup(groupJid);
    const users = entry?.users || {};
    const cutoff = Date.now() - days * DAY_MS;
    const inactive = computeInactive(participants, users, cutoff, { lidPhoneCache: globalThis.lidPhoneCache || null });
    const skip = await getSkipNums(client, senderJid);
    const targets = [];
    let skipped = 0;
    for (const item of inactive) {
        const p = participants.find(q => (q.id || q.jid || q.participant || '') === item.jid);
        const isAdmin = !!p && (p.admin === 'admin' || p.admin === 'superadmin');
        const identity = p ? participantIdentity(p) : participantIdentity(item.jid);
        if (isAdmin || isSkippedIdentity(skip, identity)) { skipped++; continue; }
        targets.push(identity.participantJid || item.jid);
    }
    let removed = 0;
    let failed = 0;
    if (mode === 'kick' && targets.length) {
        const res = await bulkRemove(client, groupJid, targets);
        removed = res.removed;
        failed = res.failed;
    }
    clearAntighostGroup(groupJid);
    try { await updateGroupSetting(groupJid, 'antighost_last', Date.now()); } catch {}
    return { total: participants.length, inactive, targets: targets.length, removed, failed, skipped, mode, days, since: entry?.since || 0 };
}

async function sendAntighostReport(client, groupJid, result, opts) {
    const days = result.days || 7;
    const ghosts = result.inactive || [];
    const prefix = (opts && opts.prefix) || '.';
    if (!ghosts.length) {
        await client.sendMessage(groupJid, { text: BOX('ANTIGHOST', [`No ghosts. Everyone spoke in the last ${days} day${days === 1 ? '' : 's'}.`]) });
        return;
    }
    const head = [`Inactive for ${days} day${days === 1 ? '' : 's'}: ${ghosts.length} ghost${ghosts.length === 1 ? '' : 's'} out of ${result.total} members`, ''];
    if (result.mode === 'kick') {
        head.push(`Removed: ${result.removed}  •  Failed: ${result.failed}  •  Skipped: ${result.skipped} (devs, sudos, admins)`);
    } else {
        head.push(`Skipped from removal: ${result.skipped} (devs, sudos, admins)`, '', `Remove them all: ${prefix}antighost kick`, `Auto-kick ghosts when due: ${prefix}antighost mode kick`);
    }
    const pages = chunk(ghosts, 50);
    for (let pi = 0; pi < pages.length; pi++) {
        const page = pages[pi];
        const mentions = [];
        const rows = [];
        page.forEach((g, i) => {
            const n = pi * 50 + i + 1;
            const tag = g.label || participantIdentity(g.jid).label;
            const label = g.name ? `${g.name} (${tag})` : tag;
            rows.push(`${n}. ${label} — ${fmtAgo(g.lastSeen)}`);
            mentions.push(g.mentionJid || g.jid);
        });
        const h = pi === 0 ? head : [`Ghosts ${pi * 50 + 1}–${pi * 50 + page.length} (continued)`];
        await client.sendMessage(groupJid, { text: BOX('ANTIGHOST', [...h, '', ...rows]), mentions });
    }
}

let _sweeperTimer = null;

function startAntighostSweeper(client) {
    if (_sweeperTimer) return;
    const tick = () => { sweepAntighost(client).catch(() => {}); };
    _sweeperTimer = setInterval(tick, SWEEP_EVERY_MS);
    global._toxicGhost = _sweeperTimer;
    setTimeout(tick, SWEEP_FIRST_MS);
}

async function sweepAntighost(client) {
    let groups = [];
    try { groups = await listAntighostGroups(); } catch { return; }
    for (const g of groups || []) {
        try {
            const gs = await getGroupSettings(g.jid);
            if (!gs?.antighost) continue;
            const days = gs.antighost_days || 7;
            const mode = gs.antighost_mode || 'report';
            const last = gs.antighost_last || 0;
            const now = Date.now();
            if (last && now - last < days * DAY_MS) continue;
            const entry = getAntighostGroup(g.jid);
            const since = entry?.since || 0;
            if (since && now - since < days * DAY_MS) continue;
            const result = await runAntighostCycle(client, g.jid, { days, mode });
            await sendAntighostReport(client, g.jid, result, {});
        } catch {}
    }
    try { pruneAntighostGroups(); flushAntighost(); } catch {}
}

export { DAY_MS, runAntighostCycle, sendAntighostReport, startAntighostSweeper, sweepAntighost };
