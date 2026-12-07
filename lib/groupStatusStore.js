import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const storeFile = path.join(__dirname, '..', 'data', 'groupStatuses.json');
const channelFile = path.join(__dirname, '..', 'data', 'channelPosts.json');
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PER_GROUP = 200;

let cache = null;
let channelCache = null;

function _isByteObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length >= 16 && keys.every(k => /^\d+$/.test(k) && typeof value[k] === 'number' && value[k] >= 0 && value[k] <= 255);
}

function _bytesToBase64(value) {
  if (value instanceof Uint8Array) return Buffer.from(value).toString('base64');
  if (value && value.type === 'Buffer' && Array.isArray(value.data)) return Buffer.from(value.data).toString('base64');
  if (_isByteObject(value)) {
    const keys = Object.keys(value).sort((a, b) => Number(a) - Number(b));
    return Buffer.from(keys.map(k => value[k])).toString('base64');
  }
  return null;
}

function _jsonReplacer(key, value) {
  if (value && typeof value === 'object') {
    const b64 = _bytesToBase64(value);
    if (b64 !== null) return { __b64: b64 };
    if (typeof value.low === 'number' && typeof value.high === 'number' && 'unsigned' in value) {
      return value.low + value.high * 4294967296;
    }
  }
  return value;
}

function _jsonReviver(key, value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    if (typeof value.__b64 === 'string') return Buffer.from(value.__b64, 'base64');
    if (value.type === 'Buffer' && Array.isArray(value.data)) return Buffer.from(value.data);
    if (typeof value.low === 'number' && typeof value.high === 'number' && 'unsigned' in value) {
      return value.low + value.high * 4294967296;
    }
    if (_isByteObject(value)) {
      const keys = Object.keys(value).sort((a, b) => Number(a) - Number(b));
      return Buffer.from(keys.map(k => value[k]));
    }
  }
  return value;
}

function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(storeFile, 'utf8'), _jsonReviver);
    if (!cache || typeof cache !== 'object') cache = {};
  } catch {
    cache = {};
  }
  return cache;
}

function save() {
  try {
    fs.mkdirSync(path.dirname(storeFile), { recursive: true });
    fs.writeFileSync(storeFile, JSON.stringify(cache, _jsonReplacer));
  } catch {}
}

function loadChannels() {
  if (channelCache) return channelCache;
  try {
    channelCache = JSON.parse(fs.readFileSync(channelFile, 'utf8'), _jsonReviver);
    if (!channelCache || typeof channelCache !== 'object') channelCache = {};
  } catch {
    channelCache = {};
  }
  return channelCache;
}

function saveChannels() {
  try {
    fs.mkdirSync(path.dirname(channelFile), { recursive: true });
    fs.writeFileSync(channelFile, JSON.stringify(channelCache, _jsonReplacer));
  } catch {}
}

function pruneGroup(list) {
  const cutoff = Date.now() - TTL_MS;
  return list.filter(e => e && e.id && (e.ts || 0) > cutoff).slice(-MAX_PER_GROUP);
}

const MEDIA_FIELDS = [
  'url', 'directPath', 'mediaKey', 'fileSha256', 'fileEncSha256',
  'mediaKeyTimestamp', 'mimetype', 'fileLength', 'seconds', 'width',
  'height', 'caption', 'ptt', 'gifPlayback', 'isAnimated', 'viewOnce',
  'fileName', 'title', 'pageCount', 'thumbnailDirectPath', 'thumbnailSha256',
  'thumbnailEncSha256', 'thumbnailHeight', 'thumbnailWidth', 'isGif',
  'static', 'duration'
];

export function pickMediaFields(mediaMsg) {
  if (!mediaMsg || typeof mediaMsg !== 'object') return null;
  const out = {};
  for (const k of MEDIA_FIELDS) {
    if (mediaMsg[k] !== undefined) out[k] = mediaMsg[k];
  }
  return Object.keys(out).length ? out : null;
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
      ts: entry.ts || Date.now(),
      type: entry.type || '',
      media: entry.media || null,
      text: entry.text || '',
      sender: entry.sender || ''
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

export function recordChannelPost(jid, entry) {
  if (!jid || !entry?.id) return;
  const store = loadChannels();
  const list = pruneGroup(Array.isArray(store[jid]) ? store[jid] : []);
  if (!list.some(e => e.id === entry.id)) {
    list.push({
      id: entry.id,
      serverId: entry.serverId || '',
      participant: entry.participant || '',
      fromMe: !!entry.fromMe,
      ts: entry.ts || Date.now(),
      type: entry.type || '',
      media: entry.media || null,
      text: entry.text || '',
      sender: entry.sender || ''
    });
  }
  store[jid] = list;
  saveChannels();
}

export function listChannelPosts(jid) {
  const store = loadChannels();
  const list = pruneGroup(Array.isArray(store[jid]) ? store[jid] : []);
  if (store[jid] && list.length !== store[jid].length) {
    store[jid] = list;
    saveChannels();
  }
  return list;
}

export function removeChannelPosts(jid, ids) {
  const store = loadChannels();
  if (!Array.isArray(store[jid])) return;
  const drop = new Set(ids);
  store[jid] = store[jid].filter(e => !drop.has(e.id));
  if (!store[jid].length) delete store[jid];
  saveChannels();
}

export function updateChannelPost(jid, id, patch) {
  const store = loadChannels();
  if (!Array.isArray(store[jid])) return;
  const entry = store[jid].find(e => e.id === id);
  if (!entry) return;
  Object.assign(entry, patch);
  saveChannels();
}
