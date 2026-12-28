import middleware from '../../utils/botUtil/middleware.js';
import { sendInteractive } from '../../lib/sendInteractive.js';
import { getGroupSettings, updateGroupSetting } from '../../database/config.js';
import { getAntighostGroup, ensureAntighostGroup, parseDaysArg, computeInactive, chunk, fmtAgo, DAY_MS } from '../../lib/antighostStore.js';
import { runAntighostCycle, sendAntighostReport } from '../../lib/antighost.js';
import { senderIdentity, participantIdentity } from '../../lib/targetResolver.js';
import { primeGroupUsernames } from '../../lib/usernameResolver.js';

const BOX = (title, lines) => {
  const body = (Array.isArray(lines) ? lines : [lines]).map(l => `│ ${l}`).join('\n');
  return `╭─❏ 「 ${title} 」\n${body}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
};

const fmtDate = (ms) => {
  if (!ms) return '—';
  try { return new Date(ms).toISOString().slice(0, 10); } catch { return '—'; }
};

async function sendGhostList(client, m, days, prefix) {
  const meta = await client.groupMetadata(m.chat);
  const participants = meta?.participants || [];
  await primeGroupUsernames(client, meta, { chat: m.chat }).catch(() => {});
  const entry = getAntighostGroup(m.chat);
  const users = entry?.users || {};
  const cutoff = Date.now() - days * DAY_MS;
  const ghosts = computeInactive(participants, users, cutoff, { lidPhoneCache: globalThis.lidPhoneCache || null });
  const tracked = Object.keys(users).length;
  if (!ghosts.length) {
    await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
    return sendInteractive(client, m, BOX('ANTIGHOST', [`No ghosts. Everyone spoke in the last ${days} day${days === 1 ? '' : 's'}.`, `Tracked: ${tracked} users since ${fmtDate(entry?.since)}`]));
  }
  const head = [
    `Inactive for ${days} day${days === 1 ? '' : 's'}: ${ghosts.length} ghost${ghosts.length === 1 ? '' : 's'} out of ${participants.length} members`,
    `Tracked: ${tracked} users since ${fmtDate(entry?.since)}`,
    '',
    `Remove them all: ${prefix}antighost kick`,
    `Auto-kick ghosts when due: ${prefix}antighost mode kick`
  ];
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
    await client.sendMessage(m.chat, { text: BOX('ANTIGHOST', [...h, '', ...rows]), mentions });
  }
  await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
}

export default {
  name: 'antighost',
  aliases: ['ag', 'agh', 'antigh', 'inactive'],
  description: 'Find and remove inactive group members',
  run: async (context) => {
    await middleware(context, async () => {
      const { client, m, args, prefix } = context;
      const pfx = prefix || '.';
      await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

      const gs = await getGroupSettings(m.chat);
      const days = gs?.antighost_days || 7;
      const enabled = !!gs?.antighost;
      const mode = gs?.antighost_mode || 'report';
      const sub = String((args && args[0]) || '').toLowerCase().trim();

      const statusLines = async () => {
        const entry = getAntighostGroup(m.chat);
        const tracked = entry ? Object.keys(entry.users || {}).length : 0;
        const last = gs?.antighost_last || 0;
        const next = last ? fmtDate(last + days * DAY_MS) : `after ${days} days of tracking`;
        return [
          `Status: ${enabled ? 'ON' : 'OFF'}  •  Inactivity: ${days} day${days === 1 ? '' : 's'}  •  Mode: ${mode}`,
          `Tracked: ${tracked} users since ${fmtDate(entry?.since)}`,
          `Next auto report: ${enabled ? next : 'off'}`,
          '',
          `${pfx}antighost 2d — set 2 days, turn on + list ghosts`,
          `${pfx}antighost list — list ghosts now`,
          `${pfx}antighost kick — remove all ghosts now`,
          `${pfx}antighost on / off — auto reports`,
          `${pfx}antighost mode kick — auto-kick ghosts when due`,
          `${pfx}antighost mode report — reports only, no kicks`
        ];
      };

      if (!sub) {
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        return sendInteractive(client, m, BOX('ANTIGHOST', await statusLines()));
      }

      if (sub === 'on') {
        ensureAntighostGroup(m.chat);
        await updateGroupSetting(m.chat, 'antighost', 1);
        await updateGroupSetting(m.chat, 'antighost_last', Date.now());
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        return sendInteractive(client, m, BOX('ANTIGHOST', [`Auto reports ON.`, `I will report ghosts every ${days} day${days === 1 ? '' : 's'} (mode: ${mode}).`, `Change it: ${pfx}antighost 2d  •  ${pfx}antighost mode kick`]));
      }

      if (sub === 'off') {
        await updateGroupSetting(m.chat, 'antighost', 0);
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        return sendInteractive(client, m, BOX('ANTIGHOST', ['Auto reports OFF.', 'Tracking keeps running, so you can still list ghosts anytime.']));
      }

      if (sub === 'list') {
        return sendGhostList(client, m, days, pfx);
      }

      if (sub === 'kick' || sub === 'remove') {
        const result = await runAntighostCycle(client, m.chat, { days, mode: 'kick', senderJid: senderIdentity(m, context.participants || context.groupMetadata?.participants || []) });
        await sendAntighostReport(client, m.chat, result, { prefix: pfx });
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        return;
      }

      if (sub === 'mode') {
        const want = String((args && args[1]) || '').toLowerCase().trim();
        if (want === 'kick' || want === 'report') {
          await updateGroupSetting(m.chat, 'antighost_mode', want);
          await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
          return sendInteractive(client, m, BOX('ANTIGHOST', [`Mode set to ${want}.`, want === 'kick' ? 'Ghosts get kicked automatically when the report is due.' : 'I will only report ghosts, never kick them.']));
        }
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        return sendInteractive(client, m, BOX('ANTIGHOST', [`Mode: ${mode}`, `${pfx}antighost mode kick — auto-kick ghosts`, `${pfx}antighost mode report — reports only`]));
      }

      const ndays = parseDaysArg(sub);
      if (ndays) {
        ensureAntighostGroup(m.chat);
        await updateGroupSetting(m.chat, 'antighost_days', ndays);
        await updateGroupSetting(m.chat, 'antighost', 1);
        await updateGroupSetting(m.chat, 'antighost_last', Date.now());
        return sendGhostList(client, m, ndays, pfx);
      }

      await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
      return sendInteractive(client, m, BOX('ANTIGHOST', await statusLines()));
    });
  }
};
