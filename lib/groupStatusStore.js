import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const storeFile = path.join(__dirname, '..', 'data', 'groupStatuses.json');
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PER_GROUP = 200;

let cache = null;

function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
    if (!cache || typeof cache !== 'object') cache = {};
  } catch {
    cache = {};
  }
  return cache;
}

function save() {
  try {
    fs.mkdirSync(path.dirname(storeFile), { recursive: true });
    fs.writeFileSync(storeFile, JSON.stringify(cache));
  } catch {}
}

function pruneGroup(list) {
  const cutoff = Date.now() - TTL_MS;
  return list.filter(e => e && e.id && (e.ts || 0) > cutoff).slice(-MAX_PER_GROUP);
}

export function recordGroupStatus(jid, entry) {
  if (!jid || !entry?.id) return;
  const store = load();
  const list = pruneGroup(Array.isArray(store[jid]) ? store[jid] : []);
  if (!list.some(e => e.id === entry.id)) {
    list.push({
      id: entry.id,
      participant: entry.participant || '',
      fromMe: !!entry.fromMe,
      ts: entry.ts || Date.now()
    });
  }
  store[jid] = list;
  save();
}

export function listGroupStatuses(jid) {
  const store = load();
  const list = pruneGroup(Array.isArray(store[jid]) ? store[jid] : []);
  if (store[jid] && list.length !== store[jid].length) {
    store[jid] = list;
    save();
  }
  return list;
}

export function removeGroupStatuses(jid, ids) {
  const store = load();
  if (!Array.isArray(store[jid])) return;
  const drop = new Set(ids);
  store[jid] = store[jid].filter(e => !drop.has(e.id));
  if (!store[jid].length) delete store[jid];
  save();
}
