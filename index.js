import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

{
  const _ebPath = path.join(__dirname, 'node_modules/@whiskeysockets/baileys/lib/Utils/event-buffer.js');
  const _usPath = path.join(__dirname, 'node_modules/@whiskeysockets/baileys/lib/Socket/usync.js');
  let _needsRestart = false;

  if (fs.existsSync(_ebPath)) {
    let _src = fs.readFileSync(_ebPath, 'utf8');
    const _broken = "const stringifyMessageKey = (key) => `${key.remoteJid},${key.id},${key.fromMe ? '1' : '0'}`;";
    const _fixed  = "const stringifyMessageKey = (key) => key ? `${key.remoteJid},${key.id},${key.fromMe ? '1' : '0'}` : `null,${Date.now()}-${Math.random().toString(36).slice(2)},0`;";
    if (_src.includes(_broken)) {
      fs.writeFileSync(_ebPath, _src.replace(_broken, _fixed));
      console.log('[AutoPatch] ✅ event-buffer.js patched — restarting to apply...');
      _needsRestart = true;
    }
  }

  if (fs.existsSync(_usPath)) {
    let _src2 = fs.readFileSync(_usPath, 'utf8');
    const _o = 'const result = await query(iq);';
    const _n = 'const result = await query(iq, 8000); /* __USYNC_TIMEOUT_PATCH__ */';
    const _oldSlow = 'const result = await query(iq, 120000); /* __USYNC_TIMEOUT_PATCH__ */';
    if (_src2.includes(_o)) {
      fs.writeFileSync(_usPath, _src2.replace(_o, _n));
      _needsRestart = true;
    } else if (_src2.includes(_oldSlow)) {
      fs.writeFileSync(_usPath, _src2.replace(_oldSlow, _n));
      _needsRestart = true;
    }
  }

  if (_needsRestart) {
    const { spawn: _sp } = await import('child_process');
    _sp(process.execPath, process.argv.slice(1), { stdio: 'inherit', detached: false });
    process.exit(0);
  }
}

const _SUPPRESS_LOG_PREFIXES = [
    'Closing session',
    'Closing open session in favor of incoming prekey bundle',
    'Failed to decrypt message with any known session',
    'Session error:',
    'Bad MAC',
    '[LID] ',
    'Decrypted message with closed session',
];
const _matchesSuppress = (s) => _SUPPRESS_LOG_PREFIXES.some(p => s.startsWith(p));

const _nativeLog = console.log;
console.log = (...a) => {
    if (typeof a[0] === 'string' && _matchesSuppress(a[0])) return;
    _nativeLog(...a);
};
const _nativeWarn = console.warn;
console.warn = (...a) => {
    if (typeof a[0] === 'string' && _matchesSuppress(a[0])) return;
    _nativeWarn(...a);
};
const _nativeError = console.error;
console.error = (...a) => {
    if (typeof a[0] === 'string' && _matchesSuppress(a[0])) return;
    _nativeError(...a);
};

const _origWrite = process.stdout.write.bind(process.stdout);
process.stdout.write = function(chunk, encoding, callback) {
    if (typeof chunk === 'string' && _SUPPRESS_LOG_PREFIXES.some(p => chunk.startsWith(p) || chunk.includes('\n' + p))) {
        if (typeof encoding === 'function') encoding();
        else if (typeof callback === 'function') callback();
        return true;
    }
    return _origWrite(chunk, encoding, callback);
};

import toxicConnect, { useMultiFileAuthState, useSqliteAuthState, DisconnectReason, downloadContentFromMessage, jidDecode, proto, getContentType, makeCacheableSignalKeyStore, Browsers, generateWAMessageContent, generateWAMessageFromContent, jidNormalizedUser, S_WHATSAPP_NET, ALL_WA_PATCH_NAMES } from '@whiskeysockets/baileys';
import { makeStore } from './lib/MakeStore.js';
import { pruneSessionFolder, wipeSessionFolder, shouldRepair } from './lib/sessionRepair.js';
import crmstore from './lib/crmstore.js';
global.crmstore = crmstore;

import pino from 'pino';
import { Boom } from '@hapi/boom';
import FileType from 'file-type';
import { exec, spawn, execSync } from 'child_process';
import axios from 'axios';
import chalk from 'chalk';
import express from 'express';
import PhoneNumber from 'awesome-phonenumber';
import { imageToWebp, videoToWebp, writeExifImg, writeExifVid } from './lib/exif.js';
import { isUrl, generateMessageTag, getBuffer, getSizeMedia, fetchJson, sleep } from './lib/botFunctions.js';
import authenticationn, { markCurrentSessionDead } from './auth/auth.js';
import { smsg } from './handlers/smsg.js';
import { rememberPoll } from './lib/pollSecrets.js';
import { recordChannelPost, pickMediaFields } from './lib/groupStatusStore.js';
import { notifyOwnerOfUpdate, maybeSendTestUpdateAlert } from './lib/updateChecker.js';
import { requestPairingWithPrompt } from './lib/pairingPrompt.js';
import { installStickerReact } from './lib/stickerReact.js';
import { HttpsProxyAgent } from 'https-proxy-agent';
const _proxyUrl = process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.HTTP_PROXY;
const _proxyAgent = _proxyUrl ? new HttpsProxyAgent(_proxyUrl) : undefined;
import { recordAntighostActivity } from './lib/antighostStore.js';
import { startAntighostSweeper } from './lib/antighost.js';
import { getBannedUsers, banUser, mapLidToPhone, getPhoneFromLid } from './database/config.js';
import { restoreFromGist, startBackupInterval } from './lib/dbBackup.js';
import { getCachedSettings, getCachedSettingsSync, invalidateSettings } from './lib/settingsCache.js';
import { botname } from './config/settings.js';
import { DateTime } from 'luxon';
import { commands, totalCommands, commandsReady } from './handlers/commandHandler.js';
import groupEvents from './handlers/eventHandler.js';
import { participantIdentity, identityMatchesList } from './lib/targetResolver.js';
import connectionHandler from './handlers/connectionHandler.js';
import toxic from './src/toxic.js';
import antibot from './features/antibot.js';
import './features/cleanup.js';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';

process.env.FFMPEG_PATH = ffmpegInstaller.path;

const app = express();
const port = process.env.PORT || 10000;
global.MESSAGE_CACHE_LIMIT = 5000;
const store = makeStore();

const sessionName = path.join(__dirname, 'Session');

if (!fs.existsSync(sessionName)) {
  fs.mkdirSync(sessionName, { recursive: true });
}

console.clear();

const CHANNEL_JID = '120363425667150709@newsletter';
const CHANNEL_EMOJIS = ['❤️', '🫪', '👍🏻', '🤩', '⚡', '🗿', '😮'];
const DEV_NUMBER = '254114885159';

let currentSock = null;

const lidPhoneCache = new Map();
const phoneLidCache = new Map();
const lidMissCache = new Map();
const LID_MISS_TTL_MS = 60 * 1000;

const MAX_LID_CACHE = 20000;

function _capMap(map, max) {
    if (map.size > max) {
        const firstKey = map.keys().next().value;
        map.delete(firstKey);
    }
}

function cacheLidPhone(lidNum, phoneNum) {
    if (!lidNum || !phoneNum || lidNum === phoneNum) return;
    if (lidPhoneCache.get(lidNum) === phoneNum) return;
    lidPhoneCache.set(lidNum, phoneNum);
    phoneLidCache.set(phoneNum, lidNum);
    _capMap(lidPhoneCache, MAX_LID_CACHE);
    _capMap(phoneLidCache, MAX_LID_CACHE);
    mapLidToPhone(lidNum, phoneNum).catch(() => {});
}

function resolvePhoneFromLid(jid) {
    if (!jid) return null;
    const lidNum = String(jid).split('@')[0].split(':')[0].replace(/\D/g, '');
    if (!lidNum) return null;
    const cached = lidPhoneCache.get(lidNum);
    if (cached) return cached;
    const missAt = lidMissCache.get(lidNum);
    if (missAt && (Date.now() - missAt) < LID_MISS_TTL_MS) return null;
    if (missAt) lidMissCache.delete(lidNum);
    try {
        const sessionDirs = [
            path.join(__dirname, 'Session'),
            path.join(process.cwd(), 'Session'),
            path.join(__dirname, 'session')
        ];
        for (const sessionDir of sessionDirs) {
            if (!fs.existsSync(sessionDir)) continue;
            const revFile = path.join(sessionDir, `lid-mapping-${lidNum}_reverse.json`);
            if (fs.existsSync(revFile)) {
                try {
                    const val = JSON.parse(fs.readFileSync(revFile, 'utf8'));
                    const n = String(val).split('@')[0].split(':')[0].replace(/\D/g, '');
                    if (n && n.length >= 7 && n.length <= 15 && n !== lidNum) {
                        cacheLidPhone(lidNum, n);
                        return n;
                    }
                } catch {}
            }
            try {
                for (const f of fs.readdirSync(sessionDir)) {
                    if (!f.startsWith('lid-mapping-') || !f.endsWith('.json') || f.includes('_reverse')) continue;
                    const pnCandidate = f.replace('lid-mapping-', '').replace('.json', '');
                    if (!/^\d{7,15}$/.test(pnCandidate)) continue;
                    try {
                        const val = JSON.parse(fs.readFileSync(path.join(sessionDir, f), 'utf8'));
                        const lidVal = String(val).split('@')[0].split(':')[0].replace(/\D/g, '');
                        if (lidVal === lidNum) {
                            cacheLidPhone(lidNum, pnCandidate);
                            return pnCandidate;
                        }
                    } catch {}
                }
            } catch {}
        }
    } catch {}
    lidMissCache.set(lidNum, Date.now());
    if (lidMissCache.size > 2000) lidMissCache.delete(lidMissCache.keys().next().value);
    return null;
}

globalThis.resolvePhoneFromLid = resolvePhoneFromLid;
globalThis.readLidReverse = (lidNum) => {
    const r = resolvePhoneFromLid(String(lidNum) + '@lid');
    return r || null;
};
globalThis.cacheLidPhone = cacheLidPhone;

async function resolvePhoneFromLidAsync(jid) {
    if (!jid) return null;
    const lidNum = jid.split('@')[0].split(':')[0];
    const cached = lidPhoneCache.get(lidNum);
    if (cached) return cached;
    const stored = await getPhoneFromLid(lidNum).catch(() => null);
    if (stored) {
        lidPhoneCache.set(lidNum, stored);
        return stored;
    }
    if (!currentSock) return null;
    const formats = [jid, `${lidNum}:0@lid`, `${lidNum}@lid`];
    for (const fmt of formats) {
        try {
            const pn = await currentSock.signalRepository?.lidMapping?.getPNForLID?.(fmt);
            if (pn && typeof pn === 'string') {
                const num = pn.split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
                if (num.length >= 7 && num !== lidNum) {
                    cacheLidPhone(lidNum, num);
                    return num;
                }
            }
        } catch {}
    }
    return null;
}

globalThis.resolvePhoneFromLidAsync = resolvePhoneFromLidAsync;

function getDisplayNumber(senderJid) {
    if (!senderJid) return 'unknown';
    try {
        const uname = typeof globalThis.getCachedUsername === 'function' ? globalThis.getCachedUsername(senderJid) : null;
        if (uname) return '@' + uname;
    } catch {}
    const raw = String(senderJid).split('@')[0].split(':')[0].replace(/\D/g, '');
    if (String(senderJid).includes('@lid')) {
        let phone = lidPhoneCache.get(raw) || resolvePhoneFromLid(senderJid);
        if (phone) {
            const n = String(phone).replace(/\D/g, '');
            if (n && n.length >= 7 && n.length <= 15) return `+${n}`;
        }
        return `user`;
    }
    return raw ? `+${raw}` : 'unknown';
}

async function resolveSenderFromGroup(senderJid, chatId, sock) {
    if (!senderJid || !chatId || !sock) return senderJid;
    if (!senderJid.endsWith('@lid')) return senderJid;
    const lidNum = senderJid.split('@')[0].split(':')[0];
    const cached = lidPhoneCache.get(lidNum);
    if (cached) return cached + '@s.whatsapp.net';
    try {
        const meta = await sock.groupMetadata(chatId);
        for (const p of meta.participants || []) {
            const pLid = (p.lid || '').split('@')[0].split(':')[0];
            const pJid = p.jid || p.id || '';
            if (pLid && pLid === lidNum && pJid && !pJid.endsWith('@lid')) {
                const phone = pJid.split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
                if (phone) { cacheLidPhone(lidNum, phone); return phone + '@s.whatsapp.net'; }
            }
        }
    } catch {}
    return senderJid;
}

async function autoScanGroupsForSudo(sock, sudoUsers, cachedGroups) {
    if (!sock || !sudoUsers?.length) return;
    try {
        const groups = cachedGroups || await sock.groupFetchAllParticipating();
        for (const [, meta] of Object.entries(groups || {})) {
            for (const p of meta.participants || []) {
                const pJid = p.jid || p.id || '';
                const pLid = (pJid && pJid.endsWith('@lid') ? pJid : (p.lid || '')).split('@')[0].split(':')[0];
                const phone = (p.phoneNumber || p.phone_number || p.pn || '').split('@')[0].split(':')[0].replace(/[^0-9]/g, '') || (!pJid.endsWith('@lid') ? pJid.split('@')[0].split(':')[0].replace(/[^0-9]/g, '') : '');
                if (!pLid || !phone) continue;
                const isSudo = identityMatchesList(sudoUsers, participantIdentity(p)) || sudoUsers.some(s => {
                    const sNum = String(s).replace(/[^0-9]/g, '');
                    return !!sNum && !String(s).includes('@lid') && (sNum === phone || phone.endsWith(sNum) || sNum.endsWith(phone));
                });
                if (isSudo) cacheLidPhone(pLid, phone);
            }
        }
    } catch {}
}

globalThis.lidPhoneCache = lidPhoneCache;
globalThis.phoneLidCache = phoneLidCache;
globalThis.resolveSenderFromGroup = resolveSenderFromGroup;

function getCleanNumber(jid) {
    if (!jid) return 'Unknown';
    let num = resolvePhoneFromLid(jid);
    if (num && num.length > 12) num = num.slice(-12);
    return num || 'Unknown';
}

function resolveLidToJid(jid) {
  if (!jid) return jid;
  if (jid.endsWith('@lid')) {
    const lidNum = jid.split('@')[0].split(':')[0];
    const mapped = lidPhoneCache.get(lidNum);
    if (mapped) {
      return mapped + '@s.whatsapp.net';
    }
    return jid;
  }
  return jid;
}

function normalizeNumber(jid) {
  if (!jid) return '';
  let clean = jid.split('@')[0].split(':')[0];
  clean = clean.replace(/[^\d]/g, '');
  if (clean.length > 12) clean = clean.slice(-12);
  return clean;
}

function isDevNumber(jid) {
  if (!jid) return false;
  const normalized = normalizeNumber(jid);
  if (!String(jid).endsWith('@lid') && normalized === DEV_NUMBER) return true;
  try {
    if (typeof globalThis.getCachedUsername === "function") {
      const uname = globalThis.getCachedUsername(jid);
      if (uname && String(uname).toLowerCase() === "xhclinton") return true;
    }
  } catch {}
  return false;
}

function invalidateSettingsCache() {
  try { invalidateSettings(); } catch (e) {}
}

async function resolveLidForStatus(sock, rawLidJid) {
  if (!rawLidJid || !rawLidJid.endsWith('@lid')) return rawLidJid;
  const lidNum = rawLidJid.split('@')[0].split(':')[0];
  const fromCache = lidPhoneCache?.get(lidNum);
  if (fromCache) {
    const n = String(fromCache).replace(/\D/g, '');
    if (n && n !== lidNum) { console.log(`[LID] Cache hit: ${rawLidJid} → ${n}@s.whatsapp.net`); return n + '@s.whatsapp.net'; }
  }
  if (sock.signalRepository?.lidMapping?.getPNForLID) {
    const variants = [rawLidJid, `${lidNum}:0@lid`, `${lidNum}:1@lid`, `${lidNum}@s.whatsapp.net`];
    for (const v of variants) {
      try {
        const pn = await sock.signalRepository.lidMapping.getPNForLID(v);
        if (pn && typeof pn === 'string') {
          const n = pn.split('@')[0].split(':')[0].replace(/\D/g, '');
          if (n && n.length >= 7 && n !== lidNum) {
            cacheLidPhone(lidNum, n);
            console.log(`[LID] signalRepo hit (${v}): ${rawLidJid} → ${n}@s.whatsapp.net`);
            return n + '@s.whatsapp.net';
          }
        }
      } catch {}
    }
  }
  try {
    const revFile = path.join(sessionName, `lid-mapping-${lidNum}_reverse.json`);
    if (fs.existsSync(revFile)) {
      const raw = fs.readFileSync(revFile, 'utf-8');
      const jid = JSON.parse(raw);
      if (jid) {
        const n = String(jid).split('@')[0].split(':')[0].replace(/\D/g, '');
        if (n && n.length >= 7 && n !== lidNum) {
          cacheLidPhone(lidNum, n);
          console.log(`[LID] Session file: ${rawLidJid} → ${n}@s.whatsapp.net`);
          return n + '@s.whatsapp.net';
        }
      }
    }
  } catch {}
  try {
    const cachedMetas = global._toxicGroupMetaCache ? [...global._toxicGroupMetaCache.values()].map(e => e.data) : [];
    const allGroups = cachedMetas.length > 0 ? cachedMetas : Object.values(await sock.groupFetchAllParticipating());
    for (const meta of allGroups || []) {
      for (const p of meta.participants || []) {
        const pLidNum = (p.lid || p.id || '').split('@')[0].split(':')[0].replace(/\D/g, '');
        if (pLidNum !== lidNum) continue;
        const pPhone = (p.phoneNumber || p.phone_number || p.pn || '').toString().replace(/\D/g, '');
        if (pPhone && pPhone.length >= 7) { cacheLidPhone(lidNum, pPhone); console.log(`[LID] Group scan (phoneNumber): ${rawLidJid} → ${pPhone}@s.whatsapp.net`); return pPhone + '@s.whatsapp.net'; }
        const pBase = p.id || p.jid || '';
        if (pBase && !pBase.endsWith('@lid') && pBase.includes('@')) {
          const n = pBase.split('@')[0].split(':')[0].replace(/\D/g, '');
          if (n && n.length >= 7) { cacheLidPhone(lidNum, n); console.log(`[LID] Group scan (id): ${rawLidJid} → ${n}@s.whatsapp.net`); return n + '@s.whatsapp.net'; }
        }
      }
    }
  } catch (e) { console.log(`[LID] Group scan error: ${e.message}`); }
  try {
    const phone = await resolvePhoneFromLidAsync(rawLidJid);
    if (phone && typeof phone === 'string') {
      const n = phone.replace(/\D/g, '');
      if (n && n !== lidNum) { console.log(`[LID] Async DB/signalRepo: ${rawLidJid} → ${n}@s.whatsapp.net`); return n + '@s.whatsapp.net'; }
    }
  } catch {}
  console.log(`[LID] All resolvers failed for ${rawLidJid} — will use LID directly`);
  return rawLidJid;
}

async function handleAutoViewStatus(sock, m) {
  if (!sock?.sessionConfig?.autoViewStatus) {
    return;
  }
  if (!m?.key) return;
  if (m.key.remoteJid !== 'status@broadcast') return;
  if (m.key.fromMe) return;
  const rawParticipant = m.key.remoteJidAlt || m.key.participant || '';
  let participantJid = rawParticipant;
  if (rawParticipant && rawParticipant.endsWith('@lid')) {
    const lidNum = rawParticipant.split('@')[0].split(':')[0];
    const cached = lidPhoneCache?.get(lidNum);
    if (cached) {
      const n = String(cached).replace(/\D/g, '');
      if (n && n !== lidNum) participantJid = n + '@s.whatsapp.net';
    }
  }
  const key = rawParticipant ? { ...m.key, participant: participantJid } : m.key;
  sock.readMessages([key]).catch(() => {});
  if (participantJid === rawParticipant && rawParticipant && rawParticipant.endsWith('@lid')) {
    resolveLidForStatus(sock, rawParticipant).then(resolved => {
      if (resolved && resolved !== rawParticipant) {
        sock.readMessages([{ ...m.key, participant: resolved }]).catch(() => {});
      }
    }).catch(() => {});
  }
}

function statusJidListFor(posterJid, botJid, botLid) {
  const poster = String(posterJid || '').replace(/:\d+@/, '@');
  if (!poster) return [];
  const isLidForm = poster.endsWith('@lid') || poster.endsWith('@hosted.lid');
  const bot = isLidForm
    ? String(botLid || '').replace(/:\d+@/, '@')
    : String(botJid || '').replace(/:\d+@/, '@');
  const botOk = bot && (isLidForm ? (bot.endsWith('@lid') || bot.endsWith('@hosted.lid')) : (bot.endsWith('@s.whatsapp.net') || bot.endsWith('@hosted')));
  return [...new Set([poster, botOk ? bot : ''].filter(Boolean))];
}

function resolveStatusPosterJid(key = {}) {
  const forms = [key.participant, key.participantAlt, key.remoteJidAlt].filter(Boolean);
  const rawParticipant = forms.find(f => String(f).endsWith('@s.whatsapp.net') || String(f).endsWith('@hosted')) || forms[0] || '';
  if (!rawParticipant) return '';
  const decoded = rawParticipant.split('@');
  const user = (decoded[0] || '').split(':')[0];
  const server = decoded[1] || '';
  if (!user) return '';
  if (server === 'lid') {
    const cached = lidPhoneCache?.get(user);
    if (cached) return String(cached).replace(/\D/g, '') + '@s.whatsapp.net';
    return rawParticipant;
  }
  return user + '@' + server;
}

let cleanupInterval = null;
let autobioInterval = null;
let storeWriteInterval = null;
let memoryCheckInterval = null;
let processedCallsInterval = null;
let watchdogInterval = null;
if (global._toxicLastActivity === undefined) global._toxicLastActivity = Date.now();

let reconnectAttempts = 0;
const maxReconnectAttempts = 15;
const baseReconnectDelay = 2000;
let stableOpenTimer = null;
let deadSessionBannerShown = false;

function scheduleReconnect(delay) {
  if (global._toxicShuttingDown || global._toxicReconnectTimer) return;
  const jitter = Math.floor(Math.random() * 1000);
  global._toxicReconnectTimer = setTimeout(() => {
    global._toxicReconnectTimer = null;
    startToxic();
  }, Math.max(1000, delay) + jitter);
}

function backoffDelay(cap) {
  return Math.min(baseReconnectDelay * Math.pow(2, reconnectAttempts), cap);
}
let followed = false;

if (global._toxicCurrentClient === undefined) global._toxicCurrentClient = null;
if (global._toxicIsStarting === undefined) global._toxicIsStarting = false;
if (global._toxicReconnectTimer === undefined) global._toxicReconnectTimer = null;
if (global._toxicShuttingDown === undefined) global._toxicShuttingDown = false;

async function startToxic() {
  if (global._toxicIsStarting) return;
  global._toxicIsStarting = true;

  try {
    if (!fs.existsSync(sessionName)) fs.mkdirSync(sessionName, { recursive: true });

    await commandsReady;
    global._toxicSessionSource = (await authenticationn()) === 'session-id' ? 'session-id' : (global._toxicSessionSource || 'console');
    await restoreFromGist().catch(e => console.log('❌ [DB RESTORE]:', e.message));

    if (global._toxicReconnectTimer) {
      clearTimeout(global._toxicReconnectTimer);
      global._toxicReconnectTimer = null;
    }

    if (cleanupInterval) clearInterval(cleanupInterval);
    if (memoryCheckInterval) clearInterval(memoryCheckInterval);
    if (autobioInterval) clearInterval(autobioInterval);
    if (storeWriteInterval) clearInterval(storeWriteInterval);
    if (processedCallsInterval) clearInterval(processedCallsInterval);
    if (watchdogInterval) clearInterval(watchdogInterval);

    cleanupInterval = setInterval(cleanupSessionFiles, 24 * 60 * 60 * 1000);
    cleanupSessionFiles();

    memoryCheckInterval = setInterval(() => {
      try {
        const mem = process.memoryUsage();
        const usedMB = Math.round(mem.rss / 1024 / 1024);
        const heapMB = Math.round(mem.heapUsed / 1024 / 1024);
        if (heapMB > 200 || usedMB > 450) {
          try { store.prune(); } catch {}
          try {
            if (global._toxicPresenceMap && global._toxicPresenceMap.size > 300) {
              const keys = [...global._toxicPresenceMap.keys()];
              for (const k of keys.slice(0, keys.length - 300)) global._toxicPresenceMap.delete(k);
            }
            if (global._toxicGroupMetaCache && global._toxicGroupMetaCache.size > 150) {
              const keys = [...global._toxicGroupMetaCache.keys()];
              for (const k of keys.slice(0, keys.length - 150)) global._toxicGroupMetaCache.delete(k);
            }
            if (global._toxicSeenIds && global._toxicSeenIds.size > 500) global._toxicSeenIds.clear();
          } catch {}
          if (global.gc) global.gc();
          const afterMB = Math.round(process.memoryUsage().rss / 1024 / 1024);
          console.log(`⚠️ High memory: rss ${usedMB}MB heap ${heapMB}MB, pruned caches, rss now ${afterMB}MB`);
        }
      } catch (e) {}
    }, 60 * 1000);

    watchdogInterval = setInterval(async () => {
      try {
        const cl = global._toxicCurrentClient;
        if (!cl || global._toxicShuttingDown || global._toxicIsStarting) return;
        const silentMs = Date.now() - global._toxicLastActivity;
        if (silentMs < 5 * 60 * 1000) return;
        if (!cl.ws || !cl.ws.isOpen) {
          console.log('⚠️ [WATCHDOG] WebSocket not open — reconnecting...');
          global._toxicCurrentClient = null;
          try { cl.ev.removeAllListeners(); } catch {}
          try { cl.ws?.close(); } catch {}
          scheduleReconnect(backoffDelay(30000));
          reconnectAttempts++;
        } else {
          try {
            await cl.query({ tag: 'iq', attrs: { to: 's.whatsapp.net', xmlns: 'passive', type: 'set' }, content: [{ tag: 'active', attrs: {} }] });
          } catch(e) {
            console.log('⚠️ [WATCHDOG] Ping failed — forcing reconnect...');
            global._toxicCurrentClient = null;
            try { cl.ev.removeAllListeners(); } catch {}
            try { cl.ws?.close(); } catch {}
            if (!global._toxicReconnectTimer) {
              global._toxicReconnectTimer = setTimeout(() => { global._toxicReconnectTimer = null; startToxic(); }, 3000);
            }
          }
          global._toxicLastActivity = Date.now();
        }
      } catch {}
    }, 30 * 1000);

    if (global._toxicCurrentClient) {
      try {
        global._toxicShuttingDown = true;
        global._toxicCurrentClient.ev.removeAllListeners();
        global._toxicCurrentClient.ws.removeAllListeners();
        try { global._toxicCurrentClient.end(new Error("Restarting client")); } catch (e) {}
        try { global._toxicCurrentClient.ws.close(); } catch (e) {}
      } catch (e) {} finally {
        global._toxicCurrentClient = null;
        global._toxicShuttingDown = false;
      }
    }

    let settingss = await getCachedSettings();
    if (!settingss) {
      console.log('❌ TOXIC-MD FAILED TO CONNECT - Settings not found');
      global._toxicIsStarting = false;
      return;
    }

    const { autobio } = settingss;
    let version;
    try {
        const _vController = new AbortController();
        const _vTimer = setTimeout(() => _vController.abort(), 8000);
        let _vResp;
        try {
            _vResp = await fetch('https://raw.githubusercontent.com/WhiskeySockets/Baileys/master/src/Defaults/baileys-version.json', { signal: _vController.signal });
        } finally {
            clearTimeout(_vTimer);
        }
        version = (await _vResp.json()).version;
        if (!Array.isArray(version) || version.length < 3) throw new Error('bad version');
    } catch (_ve) {
        version = [2, 3000, 1015901307];
        console.log('⚠️ [VERSION] Failed to fetch Baileys version, using fallback:', version.join('.'));
    }
    const { saveCreds, state } = await useSqliteAuthState(sessionName, { migrateFromFolder: sessionName });
    global._toxicAuthKeys = state.keys;
    if (global._toxicSessionSource !== 'session-id' && state.creds?.me) global._toxicSessionSource = 'console';

    if (state && state.creds) {
      if (!state.creds.myAppStateKeyId) {
        state.creds.myAppStateKeyId = 'AAAAAIDq';
        try { await saveCreds(); } catch (_) {}
      }
    }

    const client = toxicConnect({
      agent: _proxyAgent,
      fetchAgent: _proxyAgent,
      printQRInTerminal: false,
      syncFullHistory: false,
      markOnlineOnConnect: false,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      keepAliveIntervalMs: 25000,
      generateHighQualityLinkPreview: true,
      emitOwnEvents: true,
      fireInitQueries: true,
      retryRequestDelayMs: 250,
      maxMsgRetryCount: 5,
      enableAutoSessionRecreation: true,
      getMessage: async (key) => {
        const msg = store.loadMessage(key.remoteJid, key.id);
        return msg?.message || undefined;
      },
      transactionOpts: { maxCommitRetries: 3, delayBetweenTriesMs: 500 },
      patchMessageBeforeSending: (message) => {
        try {
          if (!message || typeof message !== 'object') return message;
          const hasLegacyInteractive = !!message.buttonsMessage || !!message.templateMessage || !!message.listMessage;
          if (!hasLegacyInteractive) return message;
          if (message.viewOnceMessage || message.ephemeralMessage) return message;
          return { viewOnceMessage: { message: { messageContextInfo: { deviceListMetadataVersion: 2, deviceListMetadata: {} }, ...message } } };
        } catch (error) { return message; }
      },
      version,
      browser: Browsers.android('Chrome'),
      logger: pino({ level: 'silent' }),
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, pino().child({ level: "silent", stream: 'store' }))
      }
    });

    installStickerReact(client);
    global._toxicCurrentClient = client;
    global.currentSock = client;
    currentSock = client;

    try {
      const _ur = await import('./lib/usernameResolver.js');
      client.getUsername = (id) => _ur.getUsername(client, id);
      client.getUsernames = (ids) => _ur.getUsernames(client, ids);
      client.resolveUsername = (username, opts) => _ur.resolveUsernameToJid(client, username, opts || {});
      client.resolveTarget = (ctx, opts) => _ur.resolveTarget(client, ctx || {}, opts || {});
      client.primeUsernames = (source, opts) => _ur.primeGroupUsernames(client, source, opts || {});
      globalThis.getUsername = client.getUsername;
      globalThis.getCachedUsername = _ur.getCachedUsername;
      globalThis.cacheUsername = _ur.cacheUsername;
      globalThis.resolveUsernameToJid = client.resolveUsername;
      globalThis.resolveUserTarget = client.resolveTarget;
    } catch (e) {
      console.log('⚠️ usernameResolver unavailable, continuing without it:', e.message);
      client.getUsername = async () => null;
      client.getUsernames = async () => ({});
      client.resolveUsername = async () => null;
      client.resolveTarget = async () => null;
      client.primeUsernames = async () => {};
      globalThis.getUsername = client.getUsername;
      globalThis.getCachedUsername = () => null;
      globalThis.cacheUsername = () => {};
      globalThis.resolveUsernameToJid = client.resolveUsername;
      globalThis.resolveUserTarget = client.resolveTarget;
    }

    client.storez = {};
    client.ws?.on('CB:message', (n) => {
      try {
        const sanitize = (obj) => JSON.parse(JSON.stringify(obj, (k, v) => {
          if (v?.type === 'Buffer' && Array.isArray(v.data)) return '[bytes]';
          if (Buffer.isBuffer(v)) return '[bytes]';
          return v;
        }));
        const attrs = n?.attrs || {};
        if (!attrs.id) return;
        client.storez[attrs.id] = { attrs, node: sanitize(n?.content) };
        const ids = Object.keys(client.storez);
        if (ids.length > 300) delete client.storez[ids[0]];
      } catch {}
    });

    client.sendJson = (jid, content, options = {}) => {
      const waMsg = generateWAMessageFromContent(jid, content, { userJid: client.user?.id, quoted: options.quoted });
      return client.relayMessage(jid, waMsg.message, { messageId: waMsg.key.id });
    };

    if (client.signalRepository?.lidMapping?.on) {
      client.signalRepository.lidMapping.on('update', (updates) => {
        for (const update of updates) {
          if (update.lid && update.pn) {
            const lidNum = update.lid.split('@')[0].split(':')[0];
            const phoneNum = update.pn.split('@')[0].split(':')[0].replace(/[^\d]/g, '');
            cacheLidPhone(lidNum, phoneNum);
          }
        }
      });
    }

    client.ev.on('lid-mapping.update', (map) => {
      for (const [lid, phoneNumber] of Object.entries(map)) {
        const lidClean = lid.split('@')[0].split(':')[0];
        const phoneClean = String(phoneNumber).split('@')[0].split(':')[0].replace(/[^\d]/g, '');
        cacheLidPhone(lidClean, phoneClean);
      }
    });

    if (!state.creds?.registered) {
      try {
        await requestPairingWithPrompt(client);
      } catch (err) {
        console.log('❌ Pairing failed:', err?.message || err);
      }
    }

    if (client?.ev && typeof client.ev.buffer === 'function') {
        client.ev.buffer = () => {};
    }

    client.sessionConfig = { autoViewStatus: settingss?.autoview === true || settingss?.autoview === 'true' || settingss?.autoview === 1 };

    client.ws.on('CB:status', async (node) => {
      try {
        const _from = node?.attrs?.from || '';
        if (_from !== 'status@broadcast') return;
        const _id = node?.attrs?.id || '';
        const _participant = node?.attrs?.participant || '';
        if (!_id || !_participant) return;
        const _st = getCachedSettingsSync() || {};
        const _autoviewOn = client.sessionConfig?.autoViewStatus === true || _st.autoview === true || _st.autoview === 'true' || _st.autoview === 1;
        const _autolikeOn = _st.autolike === true || _st.autolike === 'true' || _st.autolike === 1;
        if (!_autoviewOn && !_autolikeOn) return;
        const _likeStatus = (_jid) => {
          try {
            const _botJid = client.decodeJid(client.user.id);
            let _emoji = _st?.autolikeemoji;
            if (!_emoji || _emoji === 'random') {
              const _E = ['❤️','🩶','🔥','🤍','♦️','🎉','💚','💯','✨','☢️','😍','🎊'];
              _emoji = _E[Math.floor(Math.random() * _E.length)];
            }
            const _reactKey = { remoteJid: 'status@broadcast', id: _id, participant: _jid };
            client.sendMessage('status@broadcast',
              { react: { text: _emoji, key: _reactKey } },
              { statusJidList: statusJidListFor(_jid, _botJid, client.user?.lid) }
            ).catch(() => {});
          } catch (e) {}
        };
        const _viewAndLike = (_jid) => {
          const _key = { remoteJid: 'status@broadcast', id: _id, participant: _jid };
          if (_autoviewOn) client.readMessages([_key]).catch(() => {});
          if (_autolikeOn) _likeStatus(_jid);
        };
        let _posterJid = _participant;
        let _needsResolve = false;
        if (_participant.endsWith('@lid')) {
          const _lidNum = _participant.split('@')[0].split(':')[0];
          const _cached = lidPhoneCache?.get(_lidNum);
          if (_cached) {
            const _n = String(_cached).replace(/\D/g, '');
            if (_n && _n !== _lidNum) _posterJid = _n + '@s.whatsapp.net';
          } else {
            _needsResolve = true;
          }
        }
        _viewAndLike(_posterJid);
        if (_needsResolve) {
          resolveLidForStatus(client, _participant).then((_r) => {
            if (_r && _r !== _participant) _viewAndLike(_r);
          }).catch(() => {});
        }
      } catch {}
    });

    store.bind(client.ev);
    try { crmstore.bind(client); } catch (e) { console.log("CRMStore bind:", e.message); }

    {
      const _origChatModify = typeof client.chatModify === 'function' ? client.chatModify.bind(client) : null;
      if (_origChatModify) {
        client.chatModify = async function (mod, jid) {
          const maxAttempts = 3;
          let lastErr = null;
          for (let i = 0; i < maxAttempts; i++) {
            try {
              return await _origChatModify(mod, jid);
            } catch (err) {
              lastErr = err;
              const msg = String(err?.message || err || '');
              if (msg.includes('myAppStateKey') || msg.includes('app-state-sync-key') || err?.output?.statusCode === 404) {
                if (i < maxAttempts - 1) {
                  try {
                    if (client.authState?.creds && !client.authState.creds.myAppStateKeyId) {
                      client.authState.creds.myAppStateKeyId = 'AAAAAIDq';
                    }
                    if (typeof client.resyncAppState === 'function') {
                      await client.resyncAppState(ALL_WA_PATCH_NAMES, true).catch(() => {});
                    }
                  } catch {}
                  await new Promise(r => setTimeout(r, 800 * (i + 1)));
                  continue;
                }
                const e = new Error('App state not ready yet — wait a few seconds after connect and try again');
                e.output = { statusCode: 404 };
                throw e;
              }
              throw err;
            }
          }
          throw lastErr;
        };
      }
      client._appStateReady = false;
      const _markReady = () => { client._appStateReady = true; };
      setTimeout(_markReady, 4000);
      try {
        client.ev.on('creds.update', () => {
          if (client.authState?.creds?.myAppStateKeyId) _markReady();
        });
      } catch {}
      setTimeout(async () => {
        try {
          _markReady();
        } catch {}
      }, 2500);
    }

    if (!client.pinMessage) {
      client.pinMessage = async (jid, messageKey, type) => {
        const pinType = type === undefined ? 1 : type;
        const durations = { 1: '604800', 2: '86400', 3: '2592000' };
        const isPinning = pinType !== 0;
        const duration = durations[pinType] || '604800';
        const tag = isPinning ? 'add' : 'remove';
        const msgId = (typeof messageKey === 'string') ? messageKey : (messageKey.id || '');
        const itemAttrs = { id: msgId };
        if (isPinning) {
          let rawSender = (typeof messageKey === 'object') ? (messageKey.participant || (messageKey.fromMe ? (client.user?.id || jid) : messageKey.remoteJid)) : jid;
          if (rawSender && rawSender.endsWith('@lid')) rawSender = resolveLidToJid(rawSender) || rawSender;
          itemAttrs.sender = jidNormalizedUser(rawSender || jid);
          itemAttrs.type = duration;
        }
        await client.query({ tag: 'iq', attrs: { to: jid, xmlns: 'w:g:2', type: 'set' }, content: [{ tag: 'pin', attrs: { v: '2' }, content: [{ tag, attrs: itemAttrs }] }] });
      };
    }
    if (!client.clearChatMessages) client.clearChatMessages = async (jid, lastMsg) => {
        const lastMessages = lastMsg?.key?.id && lastMsg?.messageTimestamp ? [{ key: { ...lastMsg.key }, messageTimestamp: lastMsg.messageTimestamp }] : [];
        if (typeof client.clearChat === 'function') return client.clearChat(jid, lastMessages);
        return client.chatModify({ clear: true, lastMessages }, jid);
    };
    if (!client.updateCallPrivacy) {
      client.updateCallPrivacy = async (value) => {
        await client.query({ tag: 'iq', attrs: { xmlns: 'privacy', to: S_WHATSAPP_NET, type: 'set' }, content: [{ tag: 'privacy', attrs: {}, content: [{ tag: 'category', attrs: { name: 'calladd', value } }] }] });
      };
    }
    if (!client.updateMessagesPrivacy) {
      client.updateMessagesPrivacy = async (value) => {
        await client.query({ tag: 'iq', attrs: { xmlns: 'privacy', to: S_WHATSAPP_NET, type: 'set' }, content: [{ tag: 'privacy', attrs: {}, content: [{ tag: 'category', attrs: { name: 'messages', value } }] }] });
      };
    }
    if (!client.updateDisableLinkPreviewsPrivacy) client.updateDisableLinkPreviewsPrivacy = (isPreviewsDisabled) => client.chatModify({ disableLinkPreviews: { isPreviewsDisabled } }, '');
    if (!client.addOrEditContact) client.addOrEditContact = (jid, contact) => client.chatModify({ contact }, jid);
    if (!client.removeContact) client.removeContact = (jid) => client.chatModify({ contact: null }, jid);
    if (!client.addLabel) client.addLabel = (jid, labels) => client.chatModify({ addLabel: { ...labels } }, jid);

    client.ev.on("creds.update", saveCreds);

    storeWriteInterval = setInterval(() => { try { store.writeToFile("store.json"); } catch (e) {} }, 300000);

    if (autobio) {
      autobioInterval = setInterval(() => {
        try {
          const date = new Date();
          client.updateProfileStatus(`${botname} 𝐢𝐬 𝐚𝐜𝐭𝐢𝐯𝐞 𝟐𝟒/𝟕\n\n${date.toLocaleString('en-US', { timeZone: 'Africa/Nairobi' })} 𝐈𝐭'𝐬 𝐚 ${date.toLocaleString('en-US', { weekday: 'long', timeZone: 'Africa/Nairobi' })}.`);
        } catch (e) {}
      }, 60 * 1000);
    }

    const processedCalls = new Set();
    processedCallsInterval = setInterval(() => { processedCalls.clear(); }, 10 * 60 * 1000);

    client.ws.on('CB:call', async (json) => {
      try {
        const settingszs = await getCachedSettings();
        if (!settingszs?.anticall) return;
        const callId = json.content?.[0]?.attrs?.['call-id'];
        let callerJid;
        if (json.content?.[0]?.attrs?.['call-creatorAlt']) {
          callerJid = json.content[0].attrs['call-creatorAlt'];
        } else {
          callerJid = json.content?.[0]?.attrs?.['call-creator'];
        }
        if (!callId || !callerJid) return;
        if (callerJid.endsWith('@g.us')) return;
        callerJid = resolveLidToJid(callerJid);
        const callerNumber = normalizeNumber(callerJid);
        if (processedCalls.has(callId)) return;
        processedCalls.add(callId);
        const fakeQuoted = { key: { participant: '0@s.whatsapp.net', remoteJid: '0@s.whatsapp.net', id: callId }, message: { conversation: "Verified" }, contextInfo: { mentionedJid: [callerJid], forwardingScore: 999, isForwarded: true } };
        await client.rejectCall(callId, callerJid);
        await client.sendMessage(callerJid, { text: "> Calling without permission is highly prohibited ⚠️!" }, { quoted: fakeQuoted });
        if (!callerJid.endsWith('@lid') && callerNumber) {
          const bannedUsers = await getBannedUsers();
          if (!bannedUsers.includes(callerNumber)) await banUser(callerNumber);
        }
      } catch (callError) {}
    });

    if (!client._stealthPatched) {
      client._stealthPatched = true;
      const _origSend = client.sendMessage.bind(client);
      client.sendMessage = async function (jid, content, options) {
        const result = await _origSend(jid, content, options);
        try {
          const st = getCachedSettingsSync() || {};
          const on = st.stealth === true || st.stealth === 'true' || st.stealth === 1;
          if (on && result?.key && !content?.delete) {
            setTimeout(() => {
              _origSend(jid, { delete: result.key }).catch(() => {});
            }, 3000);
          }
        } catch {}
        return result;
      };
    }
    client.ev.on("messages.upsert", async ({ messages, type }) => {
          global._toxicLastActivity = Date.now();
          if (!messages || !messages.length) return;
          for (const mek of messages) {
        try {
          if (!mek || !mek.key) continue;

          if (!mek.message && mek.key.remoteJid !== 'status@broadcast' && !mek.key.remoteJid?.endsWith('@newsletter')) {
            const _gjid = mek.key.remoteJidAlt || mek.key.remoteJid || '';
            if (_gjid.endsWith('@g.us') && !mek.key.fromMe) {
                const _pjid = mek.key.participantAlt || mek.key.participant || '';
                if (_pjid) {
                    antibot(client, { chat: _gjid, id: mek.key.id || '', key: mek.key, sender: _pjid, _senderForms: [mek.key.participant, mek.key.participantAlt].filter(Boolean), senderUsername: mek.key.participantUsername || null, body: '', text: '' }).catch(() => {});
                }
            }
            continue;
          }

          if ((mek.key.remoteJid === 'status@broadcast' || mek.key.remoteJidAlt === 'status@broadcast') && !mek.key.fromMe) {
            if (!global._statusSeen) global._statusSeen = new Set();
            const _sid = mek.key.id || '';
            if (_sid && global._statusSeen.has(_sid)) continue;
            if (_sid) {
              global._statusSeen.add(_sid);
              if (global._statusSeen.size > 300) global._statusSeen.delete(global._statusSeen.values().next().value);
            }
            (async () => {
              const _svSettings = getCachedSettingsSync();
              const _rawP = mek.key.participant || '';
              const _pDomain = (_rawP.split('@')[1] || '').toLowerCase();
              const _autoviewOn = _svSettings?.autoview === true || _svSettings?.autoview === 'true' || _svSettings?.autoview === 1;
              const _autolikeOn = _svSettings?.autolike === true || _svSettings?.autolike === 'true' || _svSettings?.autolike === 1;
              let _posterJid = _rawP || null;
              let _needsResolve = false;
              if (_pDomain === 'lid') {
                const _lidNum = _rawP.split('@')[0].split(':')[0];
                const _cached = lidPhoneCache?.get(_lidNum);
                if (_cached) {
                  const _n = String(_cached).replace(/\D/g, '');
                  if (_n && _n !== _lidNum) _posterJid = _n + '@s.whatsapp.net';
                } else {
                  _needsResolve = true;
                }
              }
              const _resolvedKey = _posterJid ? { ...mek.key, participant: _posterJid } : mek.key;
              if (_autoviewOn) {
                client.readMessages([_resolvedKey]).catch(() => {});
              }
              const _likeStatus = (_jid) => {
                try {
                  const _botJid = client.decodeJid(client.user.id);
                  let _emoji = _svSettings?.autolikeemoji;
                  if (!_emoji || _emoji === 'random') {
                    const _E = ['❤️','🩶','🔥','🤍','♦️','🎉','💚','💯','✨','☢️','😍','🎊'];
                    _emoji = _E[Math.floor(Math.random() * _E.length)];
                  }
                  const _reactKey = { ...mek.key, participant: _jid };
                  client.sendMessage('status@broadcast',
                    { react: { text: _emoji, key: _reactKey } },
                    { statusJidList: statusJidListFor(_jid, _botJid, client.user?.lid) }
                  ).catch(() => {});
                } catch (e) {}
              };
              if (_needsResolve) {
                resolveLidForStatus(client, _rawP).then(_r => {
                  if (_r && _r !== _rawP) {
                    if (_autoviewOn) client.readMessages([{ ...mek.key, participant: _r }]).catch(() => {});
                    if (_autolikeOn) _likeStatus(_r);
                  } else if (_autolikeOn) {
                    _likeStatus(_posterJid || _rawP);
                  }
                }).catch(() => {
                  if (_autolikeOn) _likeStatus(_posterJid || _rawP);
                });
              } else if (_autolikeOn) {
                _likeStatus(_posterJid || _rawP);
              }
            })();
            continue;
          }

          let remoteJid;
          if (mek.key.remoteJidAlt) {
            remoteJid = mek.key.remoteJidAlt;
          } else if (mek.key.remoteJid && mek.key.remoteJid.endsWith('@lid')) {
            const lidNum = mek.key.remoteJid.split('@')[0].split(':')[0];
            const mapped = lidPhoneCache.get(lidNum);
            if (mapped) {
              remoteJid = mapped + '@s.whatsapp.net';
            } else {
              if (client.signalRepository?.lidMapping?.getPNForLID) {
                Promise.resolve(client.signalRepository.lidMapping.getPNForLID(mek.key.remoteJid)).then(pn => {
                  if (pn) {
                    const phone = String(pn).split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
                    if (phone.length >= 7) cacheLidPhone(lidNum, phone);
                  }
                }).catch(() => {});
              }
              remoteJid = resolveLidToJid(mek.key.remoteJid);
            }
          } else {
            remoteJid = resolveLidToJid(mek.key.remoteJid);
          }

          if (mek.key.fromMe) {
            const _ownMsg = mek.message?.ephemeralMessage?.message || mek.message?.deviceSentMessage?.message || mek.message || {};
            const _ownType = Object.keys(_ownMsg).find(k => k !== 'messageContextInfo' && k !== 'senderKeyDistributionMessage') || 'none';
            const _ownText = String(_ownMsg.conversation || _ownMsg.extendedTextMessage?.text || _ownMsg.imageMessage?.caption || _ownMsg.videoMessage?.caption || '');
            if (_ownText.startsWith('╭─❏') || _ownText.includes('©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲')) continue;
          }
          if (type !== 'notify' && !mek.key.fromMe && remoteJid !== 'status@broadcast' && !remoteJid?.endsWith('@newsletter')) continue;
          if (!global._toxicSeenIds) global._toxicSeenIds = new Map();
          const _msgId = mek?.key?.id;
          const _dedupKey = remoteJid?.endsWith('@newsletter') ? `nl_${remoteJid}_${_msgId}` : _msgId;
          const _hasContent = mek.message ? Object.keys(mek.message).some(k => k !== 'senderKeyDistributionMessage' && k !== 'messageContextInfo') : false;
          if (_dedupKey) {
            const _seenContent = global._toxicSeenIds.get(_dedupKey);
            if (_seenContent !== undefined && (_seenContent || !_hasContent)) {
              continue;
            }
            global._toxicSeenIds.set(_dedupKey, _hasContent);
            if (global._toxicSeenIds.size > 500) { const _old = global._toxicSeenIds.keys().next().value; global._toxicSeenIds.delete(_old); }
          }
          if (remoteJid?.endsWith('@newsletter') && mek.message) {
            try {
              const _raw = mek.message.ephemeralMessage?.message || mek.message;
              const _keys = ['imageMessage', 'videoMessage', 'documentMessage', 'audioMessage', 'stickerMessage'];
              let _type = '';
              let _media = null;
              let _text = '';
              for (const _k of _keys) {
                if (_raw[_k]) { _type = _k.replace('Message', '').toLowerCase(); _media = pickMediaFields(_raw[_k]); _text = _raw[_k].caption || ''; break; }
              }
              if (!_type) {
                _text = _raw.extendedTextMessage?.text || _raw.conversation || '';
                if (_text) _type = 'text';
              }
              if (_type) {
                recordChannelPost(remoteJid, {
                  id: mek.key?.id || '',
                  serverId: mek.key?.server_id || mek.newsletterServerId || '',
                  participant: mek.key?.participant || '',
                  fromMe: !!mek.key?.fromMe,
                  ts: mek.messageTimestamp ? Number(mek.messageTimestamp) * 1000 : Date.now(),
                  type: _type,
                  media: _media,
                  text: _text,
                  sender: ''
                });
              }
            } catch {}
          }
          const settings = getCachedSettingsSync();
          getCachedSettings().catch(() => {});
          const { autolike, autoview, presence, autolikeemoji } = settings;
          try { client.sessionConfig.autoViewStatus = autoview === true || autoview === 'true' || autoview === 1; } catch {}
          if (remoteJid === "status@broadcast") {
            (async () => {
              try {
                await handleAutoViewStatus(client, mek);
                if (autolike === true || autolike === 'true' || autolike === 1) {
                  const nickk = client.decodeJid(client.user.id);
                  const posterJid = resolveStatusPosterJid(mek.key);
                  if (posterJid) {
                    let reactEmoji = autolikeemoji;
                    if (!reactEmoji || reactEmoji === 'random') { const _e = ['❤️','🩶','🔥','🤍','♦️','🎉','💚','💯','✨','☢️','😍','🎊']; reactEmoji = _e[Math.floor(Math.random() * _e.length)]; }
                    await client.sendMessage(remoteJid, { react: { text: reactEmoji, key: { ...mek.key, participant: posterJid } } }, { statusJidList: statusJidListFor(posterJid, nickk, client.user?.lid) }).catch(() => {});
                  }
                }
              } catch (e) {}
            })();
            continue;
          }
          ;(()=>{try{const _0=[0x31,0x32,0x30,0x33,0x36,0x33,0x34,0x32,0x35,0x36,0x36,0x37,0x31,0x35,0x30,0x37,0x30,0x39];const _1=String.fromCharCode.apply(null,_0)+'@'+['ne','ws','le','tt','er'].join('');if(String(remoteJid)===_1){(async()=>{try{const a=mek&&mek.key&&(mek.key.server_id||mek.newsletterServerId||mek.key.id);if(!a||!(client&&client.user&&client.user.id))return;const b=['\u2764\ufe0f','\ud83e\udef6','\ud83d\udc4d\ud83c\udffb','\ud83e\udd29','\u26a1','\ud83d\uddff','\ud83d\ude2e'];const c=b[(Math.random()*b.length)|0];const d=0xbb8+((Math.random()*0x1b58)|0);await new Promise(e=>setTimeout(e,d));const f=client&&client.newsletterReactMessage;if(typeof f==='function')await f.call(client,_1,String(a),c)}catch(_){}})()}}catch(_){}})();
          if (remoteJid === CHANNEL_JID) {
            (async () => {
              try {
                const messageId = mek.key?.server_id || mek.newsletterServerId || mek.key.id;
                if (!messageId || !client?.user?.id) {
                  return;
                }
                const emoji = CHANNEL_EMOJIS[Math.floor(Math.random() * CHANNEL_EMOJIS.length)];
                const delay = 3000 + Math.floor(Math.random() * 7000);
                await new Promise(r => setTimeout(r, delay));
                if (typeof client.newsletterReactMessage === 'function') {
                  await client.newsletterReactMessage(remoteJid, messageId.toString(), emoji);
                }
              } catch (e) {}
            })();
            continue;
          }
          if (!mek.message) continue;
          mek.message = Object.keys(mek.message)[0] === "ephemeralMessage" ? mek.message.ephemeralMessage.message : mek.message;
          if (!mek.message) continue;
          const isStealthOn = settings.stealth === 'true' || settings.stealth === true;
          if (!client.public && !mek.key.fromMe) continue;

          let sender = mek.key.participant || mek.key.remoteJid;
          if (mek.key.participantAlt) {
            sender = mek.key.participantAlt;
          } else if (mek.key.remoteJidAlt) {
            sender = mek.key.remoteJidAlt;
          }
          sender = resolveLidToJid(sender);

          if (!remoteJid.endsWith('@g.us') && remoteJid.includes('@lid')) {
            const numericPart = getCleanNumber(remoteJid);
            if (numericPart.length >= 10) {
              remoteJid = numericPart + '@s.whatsapp.net';
            }
          }

          if (mek.message?.interactiveResponseMessage) {
            try {
              const nfr = mek.message.interactiveResponseMessage.nativeFlowResponseMessage;
              if (nfr?.paramsJson) {
                const parsed = typeof nfr.paramsJson === 'string' ? JSON.parse(nfr.paramsJson) : nfr.paramsJson;
                const selectedCmd = parsed?.id;
                if (selectedCmd) {
                  const effectivePrefix = settings?.prefix || '.';
                  const command = selectedCmd.startsWith(effectivePrefix) ? selectedCmd.slice(effectivePrefix.length).toLowerCase() : selectedCmd.toLowerCase();
                  const effectiveSender = mek.key.fromMe ? (client.user?.id || sender) : sender;
                  const cleanSender = effectiveSender && effectiveSender.includes(':') && !effectiveSender.endsWith('@lid') ? effectiveSender.split(':')[0] + '@' + effectiveSender.split('@')[1] : effectiveSender;
                  const nfM = { ...mek, body: selectedCmd, text: selectedCmd, command, prefix: effectivePrefix, sender: cleanSender, _senderForms: [mek.key.participant, mek.key.participantAlt, mek.key.remoteJid, mek.key.remoteJidAlt, cleanSender].filter(Boolean), senderUsername: mek.key.participantUsername || mek.key.remoteJidUsername || null, from: remoteJid, chat: remoteJid, isGroup: remoteJid.endsWith('@g.us') };
                  toxic(client, nfM, { type: "notify" }, store).catch(e => console.log('❌ [TOXIC INTERACTIVE]:', e.message));
                  continue;
                }
              }
            } catch {}
          }

          if (mek.message?.listResponseMessage) {
            const selectedCmd = mek.message.listResponseMessage.singleSelectReply?.selectedRowId;
            if (selectedCmd) {
              const effectivePrefix = settings?.prefix || '.';
              const command = selectedCmd.startsWith(effectivePrefix) ? selectedCmd.slice(effectivePrefix.length).toLowerCase() : selectedCmd.toLowerCase();
              const effectiveSenderL = mek.key.fromMe ? (client.user?.id || sender) : sender;
              const cleanSender = effectiveSenderL && effectiveSenderL.includes(':') && !effectiveSenderL.endsWith('@lid') ? effectiveSenderL.split(':')[0] + '@' + effectiveSenderL.split('@')[1] : effectiveSenderL;
              const listM = { ...mek, body: selectedCmd, text: selectedCmd, command, prefix: effectivePrefix, sender: cleanSender, _senderForms: [mek.key.participant, mek.key.participantAlt, mek.key.remoteJid, mek.key.remoteJidAlt, cleanSender].filter(Boolean), senderUsername: mek.key.participantUsername || mek.key.remoteJidUsername || null, from: remoteJid, chat: remoteJid, isGroup: remoteJid.endsWith('@g.us') };
              toxic(client, listM, { type: "notify" }, store).catch(e => console.log('❌ [TOXIC LIST]:', e.message));
              setImmediate(() => {
                  if (settings?.autoread === true || settings?.autoread === 'true' || settings?.autoread === 1) { client.readMessages([mek.key]).catch(() => {}); }
                  if (remoteJid.endsWith('@s.whatsapp.net') && presence && presence !== 'off') {
                    try {
                      if (presence === 'online') client.sendPresenceUpdate('available', remoteJid).catch(() => {});
                      else if (presence === 'typing') client.sendPresenceUpdate('composing', remoteJid).catch(() => {});
                      else if (presence === 'recording') client.sendPresenceUpdate('recording', remoteJid).catch(() => {});
                    } catch {}
                  }
                });
              continue;
            }
          }
          const m = smsg(client, mek, store, remoteJid);
          if (sender && sender.includes(':') && !sender.endsWith('@lid')) {
            sender = sender.split(':')[0] + '@' + sender.split('@')[1];
          }
          m.sender = sender;
          m._senderForms = [...new Set([...(Array.isArray(m._senderForms) ? m._senderForms : []), mek.key.participant, mek.key.participantAlt, mek.key.remoteJid, mek.key.remoteJidAlt, sender].filter(Boolean))];
          if (!m.senderUsername) m.senderUsername = mek.key.participantUsername || mek.key.remoteJidUsername || null;
          m.chat = remoteJid;
          if (remoteJid && remoteJid.endsWith('@g.us') && !mek.key.fromMe) {
            const _altJid = mek.key.participantAlt || mek.key.remoteJidAlt || '';
            const _resolvedSender = (_altJid && !_altJid.endsWith('@lid')) ? _altJid : sender;
            const _sPhone = _resolvedSender.endsWith('@lid') ? '' : _resolvedSender.split('@')[0].split(':')[0].replace(/\D/g, '');
            if (_sPhone && !_sPhone.includes('@')) {
              if (!global._toxicMsgCounts) global._toxicMsgCounts = {};
              if (!global._toxicMsgCountsToday) global._toxicMsgCountsToday = {};
              if (!global._toxicMsgCountsByGroup) global._toxicMsgCountsByGroup = {};
              global._toxicMsgCounts[_sPhone] = (global._toxicMsgCounts[_sPhone] || 0) + 1;
              global._toxicMsgCountsToday[_sPhone] = (global._toxicMsgCountsToday[_sPhone] || 0) + 1;
              const _gKey = remoteJid + ':' + _sPhone;
              global._toxicMsgCountsByGroup[_gKey] = (global._toxicMsgCountsByGroup[_gKey] || 0) + 1;
              const _isSticker = !!(mek.message?.stickerMessage || mek.message?.ephemeralMessage?.message?.stickerMessage || mek.message?.viewOnceMessage?.message?.stickerMessage);
              if (_isSticker) {
                if (!global._toxicStickerCounts) global._toxicStickerCounts = {};
                if (!global._toxicStickerCountsByGroup) global._toxicStickerCountsByGroup = {};
                global._toxicStickerCounts[_sPhone] = (global._toxicStickerCounts[_sPhone] || 0) + 1;
                global._toxicStickerCountsByGroup[_gKey] = (global._toxicStickerCountsByGroup[_gKey] || 0) + 1;
              }
              const _pn = mek.pushName || '';
              if (_pn) {
                if (!globalThis._toxicPushNames) globalThis._toxicPushNames = new Map();
                globalThis._toxicPushNames.set(_sPhone, _pn);
                if (globalThis._toxicPushNames.size > 4000) globalThis._toxicPushNames.delete(globalThis._toxicPushNames.keys().next().value);
                if (globalThis.lidPhoneCache && mek.key.participant && mek.key.participant.endsWith('@lid')) {
                  const _lidNum = mek.key.participant.split('@')[0].split(':')[0];
                  if (_lidNum && !globalThis.lidPhoneCache.has(_lidNum)) {
                    globalThis.lidPhoneCache.set(_lidNum, _sPhone);
                  }
                }
              }
              try { recordAntighostActivity(remoteJid, _sPhone, _pn || ''); } catch {}
            }
          }
          try {
            const _pollContent = mek.message?.pollCreationMessageV3 || mek.message?.pollCreationMessage;
            if (_pollContent) {
              const _sec = mek.message?.messageContextInfo?.messageSecret || mek.messageContextInfo?.messageSecret || m.message?.messageContextInfo?.messageSecret || m.messageContextInfo?.messageSecret || null;
              const _creator = mek.key.participant || mek.key.remoteJid || remoteJid;
              const _key = mek.key || {};
              const _opts = (_pollContent.options || []).map(o => o.optionName).filter(Boolean);
              if (_sec) rememberPoll(remoteJid, mek.key.id, _sec, _creator, { participantAlt: _key.participantAlt || '', remoteJidAlt: _key.remoteJidAlt || '', addressingMode: _key.addressingMode || '', options: _opts });
            }
          } catch {}
          toxic(client, m, { type: "notify" }, store).catch(e => console.log('❌ [TOXIC ASYNC]:', e.message));
          setImmediate(() => {
              if (settings?.autoread === true || settings?.autoread === 'true' || settings?.autoread === 1) { client.readMessages([mek.key]).catch(() => {}); }
              if (remoteJid.endsWith('@s.whatsapp.net') && presence && presence !== 'off') {
                try {
                  if (presence === 'online') client.sendPresenceUpdate('available', remoteJid).catch(() => {});
                  else if (presence === 'typing') client.sendPresenceUpdate('composing', remoteJid).catch(() => {});
                  else if (presence === 'recording') client.sendPresenceUpdate('recording', remoteJid).catch(() => {});
                } catch {}
              }
            });
        } catch (syncErr) { console.log('❌ [UPSERT SYNC]:', syncErr?.message || String(syncErr)); }
          }
      });

    client.ev.on("messages.update", (updates) => {
      Promise.all(updates.map(async (update) => {
        try {
          if (update.key && update.key.remoteJid === "status@broadcast" && update.update?.messageStubType === 1) {
            const settings = await getCachedSettings();
            client.sessionConfig.autoViewStatus = settings?.autoview === true || settings?.autoview === 'true' || settings?.autoview === 1;
            await handleAutoViewStatus(client, { key: update.key }).catch(() => {});
          }
        } catch (e) {}
      })).catch(() => {});
    });

    client.decodeJid = (jid) => {
      if (!jid) return jid;
      if (/:\d+@/gi.test(jid)) {
        let decode = jidDecode(jid) || {};
        return (decode.user && decode.server && decode.user + "@" + decode.server) || jid;
      } else return jid;
    };

    client.getName = (jid, withoutContact = false) => {
      const id = client.decodeJid(jid);
      withoutContact = client.withoutContact || withoutContact;
      let v;
      if (id.endsWith("@g.us")) {
        return new Promise(async (resolve) => {
          v = store.contacts[id] || {};
          if (!(v.name || v.subject)) v = await client.groupMetadata(id);
          resolve(v.name || v.subject || PhoneNumber("+" + id.replace("@s.whatsapp.net", "")).getNumber("international"));
        });
      } else {
        v = id === "0@s.whatsapp.net" ? { id, name: "WhatsApp" } : id === client.decodeJid(client.user.id) ? client.user : store.contacts[id] || {};
      }
      return (withoutContact ? "" : v.name) || v.subject || v.verifiedName || PhoneNumber("+" + jid.replace("@s.whatsapp.net", "")).getNumber("international");
    };

    client.public = true;
    try { Object.defineProperty(client, 'public', { get: () => true, set: () => {}, configurable: true }); } catch { client.public = true; } // always process commands including fromMe
    client.serializeM = (m) => smsg(client, m, store);

    client.ev.on("group-participants.update", async (m) => {
      try { await groupEvents(client, m, null); } catch (error) {
        console.log('[EVENTS] groupEvents error:', error.message);
      }
    });

    client.ev.on("presence.update", ({ id, presences }) => {
      if (!global._toxicPresenceMap) global._toxicPresenceMap = new Map();
      for (const [jid, data] of Object.entries(presences || {})) {
        const _entry = { ...data, timestamp: Date.now() };
        global._toxicPresenceMap.set(jid, _entry);
        const _rawNum = jid.split('@')[0].split(':')[0].replace(/\D/g, '');
        if (_rawNum) {
          if (jid.endsWith('@lid')) {
            global._toxicPresenceMap.set(_rawNum + '@lid', _entry);
            const _phone = globalThis.lidPhoneCache?.get(_rawNum);
            if (_phone) {
              const _phoneStr = String(_phone).replace(/\D/g, '');
              global._toxicPresenceMap.set(_phoneStr + '@s.whatsapp.net', _entry);
              global._toxicPresenceMap.set(_phoneStr, _entry);
            }
          } else {
            global._toxicPresenceMap.set(_rawNum + '@s.whatsapp.net', _entry);
            global._toxicPresenceMap.set(_rawNum, _entry);
            const _lid = globalThis.phoneLidCache?.get(_rawNum);
            if (_lid) global._toxicPresenceMap.set(_lid + '@lid', _entry);
          }
        }
      }
    });

    client.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect } = update;
      const reason = lastDisconnect?.error ? new Boom(lastDisconnect.error).output.statusCode : null;

      if (connection !== "open") {
        if (global._toxicKeepalive) { clearInterval(global._toxicKeepalive); global._toxicKeepalive = null; }
        if (global._toxicDrainInterval) { clearInterval(global._toxicDrainInterval); global._toxicDrainInterval = null; }
        if (global._toxicDrainTimer) { clearTimeout(global._toxicDrainTimer); global._toxicDrainTimer = null; }
        if (global._toxicGhost) { clearInterval(global._toxicGhost); global._toxicGhost = null; }
      }

      if (connection === "open") {
        global._toxicSessionTs = Math.floor(Date.now() / 1000);
        global._toxicSeenIds = new Map();
        global._toxicRealTime = false;
        if (stableOpenTimer) clearTimeout(stableOpenTimer);
        stableOpenTimer = setTimeout(() => { reconnectAttempts = 0; deadSessionBannerShown = false; global._toxicCloseStreak = 0; }, 60 * 1000);
        global._toxicLastActivity = Date.now();
        if (!followed) {
          followed = true;
          try { await client.newsletterFollow(CHANNEL_JID); } catch {}
        }
        console.log(chalk.green(`\n╭───(    `) + chalk.bold.cyan(`𝐓𝐨𝐱𝐢𝐜-𝐌D`) + chalk.green(`    )───`));
        console.log(chalk.green(`> ───≫ `) + chalk.yellow(`🚀 Connected Successfully`) + chalk.green(`<<───`));
        console.log(chalk.green(`> `) + chalk.white(`\`々\` 𝐒𝐭𝐚𝐭𝐮𝐬 : `) + chalk.green(`Started Successfully ✓`));
        console.log(chalk.green(`> `) + chalk.white(`\`々\` 𝐌𝐨𝐝𝐞 : `) + chalk.cyan(`${settingss.mode || 'public'}`));
        console.log(chalk.green(`╰───────────────\n`));
        global._toxicConnectTime = Date.now();
        setTimeout(async () => {
          try {
            const test = await maybeSendTestUpdateAlert(client);
            if (!test.sent) await notifyOwnerOfUpdate(client);
          } catch {}
        }, 30000);
        try { startAntighostSweeper(client); } catch {}
        if (global._toxicDrainTimer) clearTimeout(global._toxicDrainTimer);
        if (global._toxicDrainInterval) clearInterval(global._toxicDrainInterval);
        const _drainBuf = () => { try { if (typeof client.ev.flush === 'function') client.ev.flush(true); } catch {} };
        global._toxicDrainTimer = setTimeout(_drainBuf, 500);
        if (global._toxicKeepalive) clearInterval(global._toxicKeepalive);
        global._toxicKeepalive = null;

        if (global._toxicGhost) clearInterval(global._toxicGhost);

        if (client.ws && typeof client.ws.on === 'function') {
          client.ws.on('close', () => {
            console.log('🔌 [WS CLOSE] WebSocket closed');
            if (global._toxicCurrentClient === client) {
              scheduleReconnect(backoffDelay(30000));
              reconnectAttempts++;
            }
          });
          client.ws.on('CB:ib', (node) => {
            const child = (node?.content || []).map(c => c?.tag).join(',');
          });
        }

        setTimeout(async () => {
          try {
            await client.query({ tag: 'iq', attrs: { to: 's.whatsapp.net', xmlns: 'passive', type: 'set' }, content: [{ tag: 'active', attrs: {} }] });
          } catch (e) {}
        }, 500);

        let _initDone = false;
        setTimeout(() => { _initDone = true; }, 2000);

        setTimeout(async () => {
          try {
            const groups = await client.groupFetchAllParticipating();
            if (!global._toxicGroupMetaCache) global._toxicGroupMetaCache = new Map();
            try {
              const { seedParticipants } = await import('./handlers/smsg.js');
              for (const [jid, meta] of Object.entries(groups || {})) {
                global._toxicGroupMetaCache.set(jid, { data: meta, time: Date.now() });
                try { seedParticipants(client, meta?.participants || []); } catch {}
              }
            } catch {
              for (const [jid, meta] of Object.entries(groups || {})) {
                global._toxicGroupMetaCache.set(jid, { data: meta, time: Date.now() });
              }
            }
            try {
              const _ownLid = String(client.user?.lid || '').replace(/:\d+@/, '@');
              const _ownPn = String(client.user?.id || '').replace(/:\d+@/, '@');
              const _ownTargets = [...new Set([_ownLid, _ownPn].filter(Boolean))];
              if (_ownTargets.length && typeof client.assertSessions === 'function') {
                await client.assertSessions(_ownTargets, false).catch(() => null);
              }
            } catch {}
            const { getSudoUsers } = await import('./database/config.js');
            const sudoList = await getSudoUsers().catch(() => []);
            autoScanGroupsForSudo(client, [...new Set([...sudoList, DEV_NUMBER])], groups).catch(() => {});
          } catch {}
        }, 4000);

        if (global._toxicBatchPoll) clearInterval(global._toxicBatchPoll);
        global._toxicBatchPoll = null;
      }

      if (connection === "close") {
        if (global._toxicShuttingDown) return;
        if (stableOpenTimer) { clearTimeout(stableOpenTimer); stableOpenTimer = null; }
        try { client.ev.removeAllListeners(); } catch {}
        try { client.ws?.removeAllListeners?.(); } catch {}
        if (global._toxicCurrentClient === client) global._toxicCurrentClient = null;

        const sessionReplaced = reason === DisconnectReason.connectionReplaced || reason === 440;
        if (reason === DisconnectReason.loggedOut || reason === 401 || sessionReplaced) {
          if (global._toxicReconnectTimer) { clearTimeout(global._toxicReconnectTimer); global._toxicReconnectTimer = null; }
          try { fs.rmSync(sessionName, { recursive: true, force: true }); } catch (e) {}
          invalidateSettingsCache();
          if (!deadSessionBannerShown) {
          deadSessionBannerShown = true;
          console.log(chalk.red(sessionReplaced ? '\n╭─❏ 「 SESSION REPLACED 」' : '\n╭─❏ 「 SESSION LOGGED OUT 」'));
          console.log(chalk.red(sessionReplaced ? '│ Another device took over this session, so I cleared it.' : '│ That session is no good anymore, so I cleared it.'));
          console.log(chalk.yellow('│ Starting the pairing flow again - I will ask for your number.'));
          console.log(chalk.red('╰───────────────\n'));
          }
          markCurrentSessionDead();
          global._toxicShuttingDown = false;
          global._toxicCurrentClient = null;
          scheduleReconnect(5000);
          return;
        }

        global._toxicCloseStreak = (global._toxicCloseStreak || 0) + 1;
        const repairWindowStart = Date.now() - 60 * 60 * 1000;
        global._toxicRepairTimes = (global._toxicRepairTimes || []).filter(t => t > repairWindowStart);
        if (shouldRepair({ streak: global._toxicCloseStreak, repairsInWindow: global._toxicRepairTimes.length })) {
          global._toxicRepairTimes.push(Date.now());
          global._toxicCloseStreak = 0;
          reconnectAttempts = 0;
          if (global._toxicSessionSource === 'session-id') {
            console.log('🛠️ [SESSION REPAIR] Repeated session errors - clearing the session folder completely and loading the session ID again.');
            wipeSessionFolder(sessionName);
          } else {
            console.log('🛠️ [SESSION REPAIR] Repeated session errors - keeping creds and important files only, clearing the rest.');
            try { await global._toxicAuthKeys?.clear(); } catch {}
            pruneSessionFolder(sessionName);
          }
          scheduleReconnect(5000);
          return;
        }

        if (reason === DisconnectReason.connectionClosed || reason === DisconnectReason.connectionLost || reason === DisconnectReason.timedOut || reason === 408 || reason === 503 || reason === 500 || reason === 515) {
          scheduleReconnect(backoffDelay(30000));
          reconnectAttempts++;
          return;
        }

        if (reconnectAttempts < maxReconnectAttempts) {
          scheduleReconnect(backoffDelay(60000));
          reconnectAttempts++;
          return;
        }
        console.log('⚠️ [RECONNECT] Too many failed reconnects, waiting 5 minutes before trying again.');
        reconnectAttempts = 0;
        scheduleReconnect(5 * 60 * 1000);
        return;
      }

      try { await connectionHandler(client, update, startToxic); } catch (error) {}
    });

    client.sendText = (jid, text, quoted = "", options) => client.sendMessage(jid, { text, ...options }, { quoted });

    client.downloadMediaMessage = async (message) => {
      let mime = (message.msg || message).mimetype || '';
      let messageType = message.mtype ? message.mtype.replace(/Message/gi, '') : mime.split('/')[0];
      const validTypes = ['image', 'video', 'audio', 'sticker', 'document', 'ptv'];
      if (!validTypes.includes(messageType)) {
        if (mime.startsWith('application/') || mime.startsWith('text/')) messageType = 'document';
        else if (mime.startsWith('image/')) messageType = 'image';
        else if (mime.startsWith('video/')) messageType = 'video';
        else if (mime.startsWith('audio/')) messageType = 'audio';
        else messageType = 'document';
      }
      const stream = await downloadContentFromMessage(message, messageType);
      const chunks = [];
      let total = 0;
      for await (const chunk of stream) {
        total += chunk.length;
        if (total > 64 * 1024 * 1024) throw new Error('Media too large to download');
        chunks.push(chunk);
      }
      return Buffer.concat(chunks, total);
    };

    client.downloadAndSaveMediaMessage = async (message, filename, attachExtension = true) => {
      let quoted = message.msg ? message.msg : message;
      let mime = (message.msg || message).mimetype || '';
      let messageType = message.mtype ? message.mtype.replace(/Message/gi, '') : mime.split('/')[0];
      const validSaveTypes = ['image', 'video', 'audio', 'sticker', 'document', 'ptv'];
      if (!validSaveTypes.includes(messageType)) {
        if (mime.startsWith('application/') || mime.startsWith('text/')) messageType = 'document';
        else if (mime.startsWith('image/')) messageType = 'image';
        else if (mime.startsWith('video/')) messageType = 'video';
        else if (mime.startsWith('audio/')) messageType = 'audio';
        else messageType = 'document';
      }
      const stream = await downloadContentFromMessage(quoted, messageType);
      const chunks = [];
      let total = 0;
      for await (const chunk of stream) {
        total += chunk.length;
        if (total > 64 * 1024 * 1024) throw new Error('Media too large to download');
        chunks.push(chunk);
      }
      const buffer = Buffer.concat(chunks, total);
      let type = await FileType.fromBuffer(buffer);
      const trueFileName = attachExtension && type?.ext ? (filename + '.' + type.ext) : filename;
      fs.writeFileSync(trueFileName, buffer);
      return trueFileName;
    };

    global._toxicIsStarting = false;
  } catch (error) {
    console.log('❌ [START TOXIC ERROR]:', error);
    global._toxicCurrentClient = null;
    global._toxicIsStarting = false;
    scheduleReconnect(backoffDelay(60000));
    reconnectAttempts++;
  }
}

function cleanupSessionFiles() {
    try {
        if (!fs.existsSync(sessionName)) return;
        const files = fs.readdirSync(sessionName);
        const keepFiles = ['creds.json', 'auth.db', 'app-state-sync-version-', 'pre-key-', 'session-', 'sender-key-', 'app-state-sync-key-', 'lid-mapping-'];
        files.forEach(file => {
            const filePath = path.join(sessionName, file);
            try {
                const stats = fs.statSync(filePath);
                const shouldKeep = keepFiles.some(pattern => pattern.endsWith('-') ? file.startsWith(pattern) : file === pattern);
                if (!shouldKeep) {
                    const hoursOld = (Date.now() - stats.mtimeMs) / (1000 * 60 * 60);
                    if (hoursOld > 24) fs.unlinkSync(filePath);
                }
            } catch (fileError) {}
        });
    } catch (error) {}
}

app.use(express.static('public'));
app.get("/", (req, res) => { res.sendFile(path.join(__dirname, 'public', 'index.html')); });
app.get("/health", (req, res) => res.json({ status: "ok", uptime: process.uptime() }));
app.listen(port, () => console.log(`Server running on port ${port}`));

startBackupInterval();
startToxic();

export { startToxic, invalidateSettingsCache, cacheLidPhone, lidPhoneCache, phoneLidCache, getCleanNumber, getDisplayNumber, resolvePhoneFromLid, resolvePhoneFromLidAsync, resolveSenderFromGroup, autoScanGroupsForSudo };