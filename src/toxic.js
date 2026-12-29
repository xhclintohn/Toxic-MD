import { BufferJSON, WA_DEFAULT_EPHEMERAL, generateWAMessageFromContent, proto, generateWAMessageContent, generateWAMessage, prepareWAMessageMedia, areJidsSameUser, getContentType, downloadContentFromMessage } from '@whiskeysockets/baileys';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
import path from 'path';
import util from 'util';
import speed from 'performance-now';
import { smsg, formatp, tanggal, formatDate, getTime, sleep, clockString, fetchJson, getBuffer, jsonformat, generateProfilePicture, parseMention, getRandom, fetchBuffer, sendJson } from '../lib/botFunctions.js';
import { exec, spawn, execSync } from 'child_process';
import { TelegraPh, UploadFileUgu } from '../lib/toUrl.js';
import { commands, aliases, totalCommands } from '../handlers/commandHandler.js';
import status_saver from '../features/status_saver.js';
import gcPresence from '../features/gcPresence.js';
import antitaggc from '../features/antitag.js';
import antilink from '../features/antilink.js';
import { getGroupSettings, updateSetting } from '../database/config.js';
import { getCachedSettings, getCachedSudo, getCachedBanned, getCachedBannedGroups, getCachedSettingsSync, getCachedSudoSync, getCachedBannedSync, getCachedBannedGroupsSync } from '../lib/settingsCache.js';
import { botname, mycode } from '../config/settings.js';
import { cleanupOldMessages } from '../lib/Store.js';
import * as msgStore from '../lib/MessageStore.js';
import antistatusmention from '../features/antistatusmention.js';
import autoai from '../features/autoai.js';
import antiviewonce from '../features/antiviewonce.js';
import { handleAntiDm } from '../lib/antidm.js';
import autoreact from '../features/autoreact.js';
import toxicaiFeature from '../features/toxicai.js';
import afkFeature from '../features/afk.js';
import mentionResponder from '../features/mentionResponder.js';
import antisticker from '../features/antisticker.js';
import antivirtex from '../features/antivirtex.js';
import antihidetag from '../features/antihidetag.js';
import antispam from '../features/antispam.js';
import antibot from '../features/antibot.js';
import antibadword from '../features/antibadword.js';
import antigroupstatus from '../features/antigroupstatus.js';
import antilinkgc from '../features/antilinkgc.js';
import stickerlySession from '../features/stickerlySession.js';
import quizgames from '../features/quizgames.js';
import { suggestCommand } from '../lib/didYouMean.js';
import ownerMiddleware from '../utils/botUtil/Ownermiddleware.js';
import { lidMappingCache, seedParticipants } from '../handlers/smsg.js';
import { resolveTargetJid, resolveSenderJid, resolveQuotedJid } from '../lib/lidResolver.js';
import { getFakeQuoted } from '../lib/fakeQuoted.js';
import { runEval, buildScope, formatResult } from '../lib/evalRunner.js';
import { sendHtml } from '../lib/sendHtml.js';
import { handlePollVoteTap, extractPollVoteId } from '../lib/pollVote.js';
import { primeGroupUsernames, getCachedUsername, resolveTarget as resolveUserTarget, resolveUsernameToJid, resolveMentionsFromText } from '../lib/usernameResolver.js';
import { senderIdentity, participantIdentity, matchesIdentity, isAdminIdentity, identityMatchesList, identityKeys } from '../lib/targetResolver.js';

const USERNAME_TARGET_COMMANDS = new Set([
    'remove', 'kick', 'yeet', 'boot', 'removemember',
    'promote', 'makeadmin', 'addadmin', 'promoteuser',
    'demote', 'unadmin', 'removeadmin', 'deadmin', 'demoteuser',
    'warn', 'warns', 'warnlist', 'resetwarn', 'warncount', 'warncheck',
    'add', 'invite', 'block', 'unblock', 'ban', 'unban',
    'addsudo', 'delsudo', 'removesudo', 'powner', 'isbot', 'device',
    'pp', 'stalk', 'profile', 'whois', 'username', 'mute', 'unmute'
]);

const fakeQuoted = getFakeQuoted;
const DEV_NUMBER = '254114885159';
const OWNER_NUMBER_ENV = (process.env.OWNER_NUMBER || '').replace(/\D/g, '').slice(-12) || null;

process.setMaxListeners(50);
cleanupOldMessages();

let _toxicPict = Buffer.alloc(0);
try {
    _toxicPict = fs.readFileSync(path.resolve(__dirname, '../toxic.jpg'));
} catch (e) {
    _toxicPict = Buffer.alloc(0);
}
setInterval(() => cleanupOldMessages(), 12 * 60 * 60 * 1000);

let _cachedBotNumber = '';
let _cachedBotJid = '';
if (!global._toxicGroupMetaCache) global._toxicGroupMetaCache = new Map();
const _groupMetaCache = global._toxicGroupMetaCache;
const _groupMetaInFlight = new Map();
const GROUP_META_TTL = 300000;
const _botAdminRecheckAt = new Map();
const BOT_ADMIN_RECHECK_MS = 60000;

async function fastGroupMetadata(client, jid) {
      const now = Date.now();
      const cached = _groupMetaCache.get(jid);
      if (cached && (now - cached.time) < GROUP_META_TTL) return cached.data;
      if (_groupMetaInFlight.has(jid)) return _groupMetaInFlight.get(jid);
      const p = (async () => {
          try {
              const meta = await Promise.race([
                  client.groupMetadata(jid),
                  new Promise((_, rej) => setTimeout(() => rej(new Error('meta_timeout')), 5000))
              ]);
              _groupMetaCache.set(jid, { data: meta, time: Date.now() });
              if (_groupMetaCache.size > 200) {
                  const oldest = _groupMetaCache.keys().next().value;
                  _groupMetaCache.delete(oldest);
              }
              return meta;
          } catch (e) {
              return cached?.data || {};
          } finally {
              _groupMetaInFlight.delete(jid);
          }
      })();
      _groupMetaInFlight.set(jid, p);
      return p;
  }

async function downloadMedia(client, message, type) {
    try {
        const stream = await downloadContentFromMessage(message, type);
        let buffer = Buffer.from([]);
        for await (const chunk of stream) {
            buffer = Buffer.concat([buffer, chunk]);
        }
        return buffer;
    } catch (e) {
        return await client.downloadMediaMessage(message);
    }
}

function shouldStoreMessage(m) {
    const remoteJid = m.chat || m.key?.remoteJid;
    if (!remoteJid) return false;
    return !remoteJid.includes('@broadcast') && !remoteJid.includes('@newsletter');
}

const lidScanMissCache = new Map();
const LID_SCAN_MISS_TTL_MS = 60 * 1000;

function resolveLidToPhoneNumber(lidJid) {
    if (!lidJid || !String(lidJid).endsWith('@lid')) return lidJid;
    try {
        const lidNumber = String(lidJid).split('@')[0].split(':')[0].replace(/\D/g, '');
        if (!lidNumber) return lidJid;
        const missAt = lidScanMissCache.get(lidNumber);
        if (missAt && (Date.now() - missAt) < LID_SCAN_MISS_TTL_MS) return lidJid;
        if (missAt) lidScanMissCache.delete(lidNumber);

        let mapped = lidMappingCache.get(lidNumber)
            || (globalThis.lidPhoneCache && globalThis.lidPhoneCache.get(lidNumber));

        if (mapped) {
            const n = String(mapped).split('@')[0].replace(/\D/g, '');
            if (n && n.length >= 7 && n.length <= 15 && n !== lidNumber) {
                return n + '@s.whatsapp.net';
            }
        }

        try {
            const { resolveJidFromLid } = require ? null : null;
        } catch {}
        try {
            // dynamic import path not available sync — read session files directly
            const sessionDirs = [
                path.join(__dirname, '../Session'),
                path.join(process.cwd(), 'Session'),
                path.join(__dirname, '../session')
            ];
            for (const sessionDir of sessionDirs) {
                if (!fs.existsSync(sessionDir)) continue;
                const revFile = path.join(sessionDir, `lid-mapping-${lidNumber}_reverse.json`);
                if (fs.existsSync(revFile)) {
                    const raw = fs.readFileSync(revFile, 'utf-8');
                    const jid = JSON.parse(raw);
                    const n = String(jid).split('@')[0].split(':')[0].replace(/\D/g, '');
                    if (n && n.length >= 7 && n.length <= 15 && n !== lidNumber) {
                        lidMappingCache.set(lidNumber, n);
                        if (globalThis.lidPhoneCache) globalThis.lidPhoneCache.set(lidNumber, n);
                        return n + '@s.whatsapp.net';
                    }
                }
                try {
                    for (const f of fs.readdirSync(sessionDir)) {
                        if (!f.startsWith('lid-mapping-') || !f.endsWith('.json') || f.includes('_reverse')) continue;
                        const pnCandidate = f.replace('lid-mapping-', '').replace('.json', '');
                        if (!/^\d{7,15}$/.test(pnCandidate)) continue;
                        try {
                            const val = JSON.parse(fs.readFileSync(path.join(sessionDir, f), 'utf-8'));
                            const lidVal = String(val).split('@')[0].split(':')[0].replace(/\D/g, '');
                            if (lidVal === lidNumber) {
                                lidMappingCache.set(lidNumber, pnCandidate);
                                if (globalThis.lidPhoneCache) globalThis.lidPhoneCache.set(lidNumber, pnCandidate);
                                return pnCandidate + '@s.whatsapp.net';
                            }
                        } catch {}
                    }
                } catch {}
            }
        } catch {}
        lidScanMissCache.set(lidNumber, Date.now());
        if (lidScanMissCache.size > 2000) lidScanMissCache.delete(lidScanMissCache.keys().next().value);
        return lidJid;
    } catch (e) {
        return lidJid;
    }
}

function getMentionTag(jid, participants) {
    if (!jid) return 'user';
    const identity = participantIdentity(jid);
    const matched = participants?.length ? senderIdentity({ chat: 'x@g.us', sender: jid, _senderForms: [jid] }, participants) : identity;
    if (matched.username) return matched.username;
    if (matched.pn) return matched.pn;
    const resolved = String(jid).endsWith('@lid') ? resolveLidToPhoneNumber(jid) : jid;
    const num = String(resolved).split('@')[0].split(':')[0].replace(/\D/g, '');
    if (!num) return 'user';
    if (String(resolved).endsWith('@lid') || num.length > 15) return 'user';
    return num;
}

function getCleanNumber(jid) {
    if (!jid) return 'Unknown';
    let clean = jid.split('@')[0].split(':')[0];
    clean = clean.replace(/[^\d]/g, '');
    if (clean.length > 12) clean = clean.slice(-12);
    return clean;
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
        const uname = getCachedUsername(jid);
        if (uname && String(uname).toLowerCase() === "xhclinton") return true;
    } catch {}
    return false;
}

function getMessageType(message) {
    if (!message) return '❓ Unknown';
    const viewOnce = message.viewOnceMessage || message.viewOnceMessageV2 || message.viewOnceMessageV2Extension;
    if (viewOnce) {
        const inner = viewOnce.message || viewOnce;
        if (inner.imageMessage) return '👁️ View Once Image';
        if (inner.videoMessage) return '👁️ View Once Video';
        if (inner.audioMessage) return '👁️ View Once Audio';
        return '👁️ View Once';
    }
    if (message.imageMessage?.viewOnce) return '👁️ View Once Image';
    if (message.videoMessage?.viewOnce) return '👁️ View Once Video';
    if (message.conversation) return '📝 Text';
    if (message.imageMessage) return '🖼️ Image';
    if (message.videoMessage) return '🎥 Video';
    if (message.audioMessage) return '🔊 Audio';
    if (message.stickerMessage) return '😀 Sticker';
    if (message.documentMessage) return '📄 Document';
    if (message.documentWithCaptionMessage) return '📄 Document';
    if (message.contactMessage) return '👤 Contact';
    if (message.contactsArrayMessage) return '👤 Contacts';
    if (message.locationMessage) return '📍 Location';
    if (message.liveLocationMessage) return '📍 Live Location';
    if (message.pollCreationMessage || message.pollCreationMessageV3) return '📊 Poll';
    if (message.extendedTextMessage?.text) return '📝 Extended Text';
    if (message.buttonsResponseMessage) return '🔘 Button Response';
    if (message.listResponseMessage) return '📋 List Response';
    if (message.templateButtonReplyMessage) return '🎨 Template Button';
    if (message.editedMessage) return '✏️ Edited';
    return '❓ Unknown';
}

function extractInnerMessage(message) {
    if (!message) return message;
    if (message.ephemeralMessage?.message) return extractInnerMessage(message.ephemeralMessage.message);
    if (message.viewOnceMessage?.message) return extractInnerMessage(message.viewOnceMessage.message);
    if (message.viewOnceMessageV2?.message) return extractInnerMessage(message.viewOnceMessageV2.message);
    if (message.viewOnceMessageV2Extension?.message) return extractInnerMessage(message.viewOnceMessageV2Extension.message);
    if (message.documentWithCaptionMessage?.message) return message.documentWithCaptionMessage.message;
    return message;
}

function isViewOnceMessage(rawMessage) {
    if (!rawMessage) return false;
    if (rawMessage.viewOnceMessage || rawMessage.viewOnceMessageV2 || rawMessage.viewOnceMessageV2Extension) return true;
    const inner = extractInnerMessage(rawMessage);
    if (inner?.imageMessage?.viewOnce === true) return true;
    if (inner?.videoMessage?.viewOnce === true) return true;
    return false;
}

function getViewOnceMedia(rawMessage) {
    const voWrapper = rawMessage.viewOnceMessage || rawMessage.viewOnceMessageV2 || rawMessage.viewOnceMessageV2Extension;
    if (voWrapper) {
        const inner = voWrapper.message || voWrapper;
        return { image: inner.imageMessage || null, video: inner.videoMessage || null, audio: inner.audioMessage || inner.pttMessage || null };
    }
    const inner = extractInnerMessage(rawMessage);
    return {
        image: inner?.imageMessage?.viewOnce ? inner.imageMessage : null,
        video: inner?.videoMessage?.viewOnce ? inner.videoMessage : null,
        audio: inner?.audioMessage?.viewOnce ? inner.audioMessage : (inner?.pttMessage?.viewOnce ? inner.pttMessage : null)
    };
}

function hasMediaKeys(mm) {
    return !!(mm && (mm.url || mm.directPath || mm.mediaKey));
}

function unwrapViewOnce(raw) {
    if (!raw) return null;
    const voKeys = ['viewOnceMessageV2Extension', 'viewOnceMessageV2', 'viewOnceMessage'];
    for (const k of voKeys) {
        if (raw[k]?.message) return raw[k].message;
    }
    return raw;
}

function mediaKindOf(inner) {
    if (!inner) return null;
    if (inner.imageMessage) return 'image';
    if (inner.videoMessage) return 'video';
    if (inner.audioMessage || inner.pttMessage) return 'audio';
    return null;
}

async function downloadDeletedMedia(client, store, chatJid, senderJid, mediaMsg, type) {
    if (mediaMsg && hasMediaKeys(mediaMsg)) {
        try {
            const buf = await downloadMedia(client, mediaMsg, type);
            if (buf?.length) return buf;
        } catch {}
    }
    try {
        const cache = Array.isArray(store?.chats?.[chatJid]) ? store.chats[chatJid] : [];
        const sender = String(senderJid || '').split(':')[0];
        const cands = cache.map((x) => {
            if (!x) return null;
            const raw = x.message || null;
            if (!raw) return null;
            const inner = unwrapViewOnce(raw);
            const kind = mediaKindOf(inner);
            const mm = kind ? inner[kind + 'Message'] : null;
            const ts = x.timestamp || (x.messageTimestamp ? Number(x.messageTimestamp) * 1000 : 0);
            const xs = String(x.sender || x.key?.participant || '').split(':')[0];
            return { mm, ts, xs, hasKeys: hasMediaKeys(mm) };
        }).filter(c => c && c.hasKeys && c.xs === sender && (Date.now() - c.ts) < 300000);
        cands.sort((a, b) => b.ts - a.ts);
        if (cands.length) {
            const pick = cands[0];
            const buf = await downloadMedia(client, pick.mm, type);
            if (buf?.length) return buf;
        }
    } catch {}
    return null;
}

function describeInteractive(msg) {
    if (!msg) return '';
    const parts = [];
    const im = msg.interactiveMessage;
    if (im) {
        if (im.body?.text) parts.push(im.body.text);
        if (im.header?.title) parts.push(im.header.title);
        if (im.header?.subtitle) parts.push(im.header.subtitle);
        if (im.footer?.text) parts.push(im.footer.text);
        const flow = im.nativeFlowMessage;
        if (flow?.buttons) {
            for (const b of flow.buttons) {
                if (b?.name) parts.push('[' + b.name + ']');
            }
        }
        if (flow?.paramsJson) {
            try {
                const pj = JSON.parse(flow.paramsJson);
                if (pj?.display_text) parts.push(pj.display_text);
            } catch {}
        }
    }
    const bm = msg.buttonsMessage;
    if (bm) {
        if (bm.contentText) parts.push(bm.contentText);
        if (bm.headerText) parts.push(bm.headerText);
        if (bm.footerText) parts.push(bm.footerText);
        for (const b of (bm.buttons || [])) {
            if (b?.buttonText?.displayText) parts.push('[' + b.buttonText.displayText + ']');
        }
    }
    const lm = msg.listMessage;
    if (lm) {
        if (lm.description) parts.push(lm.description);
        if (lm.title) parts.push(lm.title);
        if (lm.buttonText) parts.push('[' + lm.buttonText + ']');
        for (const s of (lm.sections || [])) {
            for (const r of (s.rows || [])) {
                if (r?.title) parts.push('• ' + r.title + (r.description ? ' — ' + r.description : ''));
            }
        }
    }
    const tm = msg.templateMessage?.hydratedTemplate;
    if (tm) {
        if (tm.hydratedContentText) parts.push(tm.hydratedContentText);
        if (tm.hydratedTitleText) parts.push(tm.hydratedTitleText);
        if (tm.hydratedFooterText) parts.push(tm.hydratedFooterText);
        for (const b of (tm.hydratedButtons || [])) {
            if (b?.hydratedButtonText?.displayText) parts.push('[' + b.hydratedButtonText.displayText + ']');
        }
    }
    const tr = msg.templateButtonReplyMessage;
    if (tr?.selectedDisplayText) parts.push('Tapped: ' + tr.selectedDisplayText);
    const br = msg.buttonsResponseMessage;
    if (br?.selectedDisplayText) parts.push('Tapped: ' + br.selectedDisplayText);
    const lr = msg.listResponseMessage;
    if (lr?.title) parts.push('Picked: ' + lr.title + (lr.description ? ' — ' + lr.description : ''));
    return parts.filter(Boolean).join('\n');
}

function extractAnyText(msg) {
    if (!msg) return '';
    if (msg.conversation) return msg.conversation;
    if (msg.extendedTextMessage?.text) return msg.extendedTextMessage.text;
    if (msg.imageMessage?.caption) return msg.imageMessage.caption;
    if (msg.videoMessage?.caption) return msg.videoMessage.caption;
    if (msg.documentMessage?.caption) return msg.documentMessage.caption;
    if (msg.documentWithCaptionMessage?.message?.documentMessage?.caption) return msg.documentWithCaptionMessage.message.documentMessage.caption;
    return '';
}

export default async (client, m, chatUpdate, store) => {
    if (!_cachedBotJid && client.user?.id) {
        _cachedBotJid = client.decodeJid(client.user.id);
        if (_cachedBotJid && _cachedBotJid.includes(':')) {
            _cachedBotJid = _cachedBotJid.split(':')[0];
        }
    }

    m._senderForms = [...new Set([...(Array.isArray(m._senderForms) ? m._senderForms : []), m.sender, m.key?.participant, m.key?.participantAlt, m.key?.remoteJid, m.key?.remoteJidAlt].filter(Boolean))];
    if (!m.senderUsername) m.senderUsername = m.key?.participantUsername || m.key?.remoteJidUsername || m.key?.username || null;
    if (m.key?.fromMe === true) {
        m.fromMe = true;
        m.sender = client.user?.id || client.decodeJid(client.user?.id);
    } else {
        m.fromMe = false;
        const alt = m.key?.participantAlt || m.key?.remoteJidAlt || '';
        const primary = m.key?.participant || m.key?.remoteJid || '';
        if (alt && String(alt).endsWith('@s.whatsapp.net')) {
            m.sender = alt;
        } else if (primary && String(primary).endsWith('@s.whatsapp.net')) {
            m.sender = primary;
        } else if (alt && !String(alt).endsWith('@lid')) {
            m.sender = alt;
        } else if (primary && !String(primary).endsWith('@lid')) {
            m.sender = primary;
        } else {
            m.sender = alt || primary || m.sender;
        }
    }

    if (m.sender && String(m.sender).endsWith('@lid')) {
        const resolved = resolveLidToPhoneNumber(m.sender);
        if (resolved && !String(resolved).endsWith('@lid')) {
            m.sender = resolved;
        } else if (client?.signalRepository?.lidMapping?.getPNForLID) {
            const _pendingLid = m.sender;
            const _pendingLidNum = _pendingLid.split('@')[0].split(':')[0].replace(/\D/g, '');
            client.signalRepository.lidMapping.getPNForLID(_pendingLid).then(pn => {
                if (!pn || typeof pn !== 'string') return;
                const num = pn.split('@')[0].replace(/\D/g, '');
                if (num && num.length >= 7 && num.length <= 15 && num !== _pendingLidNum) {
                    lidMappingCache.set(_pendingLidNum, num);
                    if (globalThis.lidPhoneCache) globalThis.lidPhoneCache.set(_pendingLidNum, num);
                    if (typeof globalThis.cacheLidPhone === 'function') globalThis.cacheLidPhone(_pendingLidNum, num);
                }
            }).catch(() => {});
        }
    }
    if (m.chat && String(m.chat).endsWith('@lid')) {
        m.chat = resolveLidToPhoneNumber(m.chat);
    }

      // ── Message count tracking (for autoreport) ──
      if (!m.key?.fromMe && m.sender) {
          const _cPhone = String(m.sender).endsWith('@lid') ? '' : m.sender.split('@')[0].split(':')[0].replace(/\D/g, '');
          if (_cPhone && /^\d{7,15}$/.test(_cPhone)) {
              if (!global._toxicMsgCounts) global._toxicMsgCounts = {};
              if (!global._toxicMsgCountsToday) global._toxicMsgCountsToday = {};
              global._toxicMsgCounts[_cPhone] = (global._toxicMsgCounts[_cPhone] || 0) + 1;
              global._toxicMsgCountsToday[_cPhone] = (global._toxicMsgCountsToday[_cPhone] || 0) + 1;
          }
      }
  
    if (shouldStoreMessage(m)) {
        const _sRjid = m.chat || m.key?.remoteJid;
        const _sNjid = _sRjid;
        if (_sNjid && m.key?.id) {
            const msgKeys = Object.keys(m.message || {});
            const isUseless = msgKeys.length === 0 ||
                (msgKeys.length === 1 && (msgKeys[0] === 'protocolMessage' || msgKeys[0] === 'senderKeyDistributionMessage')) ||
                (msgKeys.length === 2 && msgKeys.includes('senderKeyDistributionMessage') && msgKeys.includes('messageContextInfo'));
            if (!isUseless) {
                const _sMid = m.key.id;
                const _sSender = m.sender || m.key.participant || m.key.remoteJid || '';
                const _sPayload = { key: m.key, message: m.message || {}, pushName: m.pushName || '', sender: _sSender, senderUsername: m.senderUsername || null, _senderForms: m._senderForms || [] };
                await msgStore.saveMessage(_sMid, _sNjid, _sSender, _sPayload).catch(() => {});
            }
        }
    }

    if (store && shouldStoreMessage(m)) {
        const _s2Rjid = m.chat || m.key?.remoteJid;
        const _s2Njid = _s2Rjid;
        if (_s2Njid) {
            if (!store.chats) store.chats = Object.create(null);
            if (!store.messageMap) store.messageMap = Object.create(null);
            if (!store.chats[_s2Njid]) store.chats[_s2Njid] = [];
            const _s2Mid = m.key.id;
            store.chats[_s2Njid].push({ ...m, message: m.message || {}, timestamp: Date.now(), originalRemoteJid: _s2Rjid, normalizedRemoteJid: _s2Njid });
            store.messageMap[_s2Mid] = { normalizedJid: _s2Njid, originalJid: _s2Rjid, timestamp: Date.now() };
            if (store.chats[_s2Njid].length > 20) {
                const _rmMsg = store.chats[_s2Njid].shift();
                if (_rmMsg?.key?.id) delete store.messageMap[_rmMsg.key.id];
            }
        }
    }

    if (m.chat && m.chat.endsWith('@g.us')) {
        antibot(client, m).catch(e => console.log('❌ [ANTIBOT]:', e.message));
    }

    const _tapBody = extractPollVoteId(m);
    if (_tapBody.startsWith('pv|')) {
        await handlePollVoteTap(client, m, resolveLidToPhoneNumber).catch(e => console.log('❌ [POLLVOTE]:', e?.message || e));
        return;
    }

        if (m.key?.fromMe || m.fromMe) {
        const _allPfx = ['.','!','#','/','$','?','+','-','*','\~','@','%','&','^','=','|'];
        const _deepText = (msg) => {
            if (!msg || typeof msg !== 'object') return '';
            if (typeof msg.conversation === 'string') return msg.conversation;
            if (typeof msg.extendedTextMessage?.text === 'string') return msg.extendedTextMessage.text;
            if (typeof msg.imageMessage?.caption === 'string') return msg.imageMessage.caption;
            if (typeof msg.videoMessage?.caption === 'string') return msg.videoMessage.caption;
            if (msg.deviceSentMessage?.message) return _deepText(msg.deviceSentMessage.message);
            if (msg.ephemeralMessage?.message) return _deepText(msg.ephemeralMessage.message);
            if (msg.viewOnceMessage?.message) return _deepText(msg.viewOnceMessage.message);
            if (msg.viewOnceMessageV2?.message) return _deepText(msg.viewOnceMessageV2.message);
            if (msg.viewOnceMessageV2Extension?.message) return _deepText(msg.viewOnceMessageV2Extension.message);
            try {
                const id = msg.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
                if (id) return (typeof id === 'string' ? JSON.parse(id) : id)?.id || '';
            } catch {}
            return msg.buttonsResponseMessage?.selectedButtonId || msg.templateButtonReplyMessage?.selectedId || '';
        };
        let _fmBody = (m.text || m.body || _deepText(m.message) || '').trim();
        if (!_fmBody) _fmBody = _deepText(m.message?.deviceSentMessage?.message || m.message).trim();
        if (!_fmBody || !_allPfx.some(p => _fmBody.startsWith(p))) return;
        m.text = _fmBody;
        m.body = _fmBody;
    }

    
    try {
        const rawSudoUsers = getCachedSudoSync();
        const rawBannedUsers = getCachedBannedSync();
        const rawBannedGroups = getCachedBannedGroupsSync();
        const fetchedSettings = getCachedSettingsSync();
        getCachedSettings().catch(() => {});
        getCachedBannedGroups().catch(() => {});
        const sudoUsers = Array.isArray(rawSudoUsers) ? rawSudoUsers : [];
        const bannedUsers = Array.isArray(rawBannedUsers) ? rawBannedUsers : [];
        const bannedGroups = Array.isArray(rawBannedGroups) ? rawBannedGroups : [];
        let settings = fetchedSettings;

        if (!settings) { try { settings = await getCachedSettings(); } catch {} if (!settings) return; }

        const { prefix, mode, gcpresence, antitag, antidelete: antideleteSetting, antilink: antilinkSetting, chatbotpm: chatbotpmSetting, packname, multiprefix, stealth } = settings;

        var body =
            m.text ||
            m.body ||
            m.message?.conversation ||
            m.message?.extendedTextMessage?.text ||
            m.message?.deviceSentMessage?.message?.conversation ||
            m.message?.deviceSentMessage?.message?.extendedTextMessage?.text ||
            m.message?.ephemeralMessage?.message?.conversation ||
            m.message?.ephemeralMessage?.message?.extendedTextMessage?.text ||
            m.message?.imageMessage?.caption ||
            m.message?.videoMessage?.caption ||
            m.message?.documentMessage?.caption ||
            m.message?.buttonsResponseMessage?.selectedButtonId ||
            m.message?.listResponseMessage?.singleSelectReply?.selectedRowId ||
            m.message?.templateButtonReplyMessage?.selectedId ||
            m.message?.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson ||
            "";

        body = typeof body === 'string' ? body : '';

        if (m.message?.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson) {
            try {
                const _pfj = m.message.interactiveResponseMessage.nativeFlowResponseMessage.paramsJson;
                const params = typeof _pfj === 'string' ? JSON.parse(_pfj) : _pfj;
                body = params?.id || body;
            } catch (e) {}
        }

        if (m.message?.templateButtonReplyMessage?.selectedId) {
            body = m.message.templateButtonReplyMessage.selectedId;
        }

        const Tag = m.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
        var msgToxic = m.message?.extendedTextMessage?.contextInfo?.quotedMessage || null;
        var budy = typeof m.text == "string" ? m.text : "";

        const timestamp = speed();
        const toxicspeed = speed() - timestamp;
        const pict = _toxicPict;

        const ALL_PREFIXES = ['.','!','#','/','$','?','+','-','*','\~','@','%','&','^','=','|'];
        const _pfx = typeof prefix === 'string' ? prefix.trim() : prefix;
        let commandName = null;
        let usedPrefix = _pfx;

        if (body) {
            if (multiprefix === 'true' || multiprefix === true) {
                const mp = ALL_PREFIXES.find(p => body.startsWith(p));
                if (mp) {
                    const _r1 = body.slice(mp.length).trim().split(/\s+/)[0].toLowerCase();
                    commandName = _r1.replace(/^[^\w+]+/, '') || _r1;
                    usedPrefix = mp;
                } else if (!_pfx) {
                    const _r4 = body.trim().split(/\s+/)[0].toLowerCase();
                    commandName = _r4.replace(/^[^\w+]+/, '') || _r4;
                }
            } else {
                if (_pfx && body.startsWith(_pfx)) {
                    const _r2 = body.slice(_pfx.length).trim().split(/\s+/)[0].toLowerCase();
                    commandName = _r2.replace(/^[^\w+]+/, '') || _r2;
                    usedPrefix = _pfx;
                } else if (body.startsWith('/') && _pfx !== '/') {
                    const _r3 = body.slice(1).trim().split(/\s+/)[0].toLowerCase();
                    commandName = _r3.replace(/^[^\w+]+/, '') || _r3;
                    usedPrefix = '/';
                } else if (!_pfx) {
                    const _r4 = body.trim().split(/\s+/)[0].toLowerCase();
                    commandName = _r4.replace(/^[^\w+]+/, '') || _r4;
                }
            }
        }

        let resolvedCommandName = aliases[commandName] || commandName;
        let cmd = commands[resolvedCommandName];
        const args = body.slice(usedPrefix.length).trim().split(/ +/).slice(1);
        const pushname = m.pushName || "No Name";
        if (!_cachedBotNumber && client?.user?.id) {
            _cachedBotNumber = client.decodeJid(client.user.id);
            if (_cachedBotNumber && _cachedBotNumber.includes(':')) {
                _cachedBotNumber = _cachedBotNumber.split(':')[0];
            }
        }
        let botNumber = _cachedBotNumber || client.decodeJid(client.user.id);
        if (botNumber && botNumber.includes(':')) {
            botNumber = botNumber.split(':')[0];
        }

        m._senderForms = [m.sender, m.key?.participant, m.key?.participantAlt, m.key?.remoteJidAlt, m.key?.remoteJid].filter(Boolean);
        if (m.sender && String(m.sender).endsWith('@lid')) {
            const _needSender = !!cmd || !String(m.chat || '').endsWith('@g.us');
            try {
                if (_needSender) {
                    const _resolvedSender = await Promise.race([
                        resolveSenderJid(m.sender, m.chat, client, m.key).catch(() => null),
                        new Promise(r => setTimeout(() => r(null), 800))
                    ]);
                    if (_resolvedSender && !String(_resolvedSender).endsWith('@lid')) m.sender = _resolvedSender;
                } else {
                    resolveSenderJid(m.sender, m.chat, client, m.key).catch(() => null);
                }
            } catch {}
            
        }
        if (cmd && m.quoted && m.quoted.sender && String(m.quoted.sender).endsWith('@lid')) {
            try {
                const _resolvedQuoted = await Promise.race([
                    resolveQuotedJid(m.quoted.sender, { chatJid: m.chat, quotedChatJid: m.quoted.chat, quotedId: m.quoted.id, isGroup: !!m.isGroup, client, store, getMessage: (id) => msgStore.getMessage(id) }).catch(() => null),
                    new Promise(r => setTimeout(() => r(null), 1000))
                ]);
                if (_resolvedQuoted && !String(_resolvedQuoted).endsWith('@lid')) m.quoted.sender = _resolvedQuoted;
            } catch {}
            
        }
        let _senderIdentity = senderIdentity(m);
        if (_senderIdentity.username && !m.senderUsername) m.senderUsername = _senderIdentity.username;
        m.senderIdentity = _senderIdentity;
        const _botIdentity = participantIdentity({ id: client.user?.id || botNumber, lid: client.user?.lid || '', username: client.user?.username || '' });
        m.botIdentity = _botIdentity;
        const senderNormalized = _senderIdentity.pn || (String(m.sender || '').endsWith('@lid') ? '' : normalizeNumber(m.sender));
        const botNormalized = _botIdentity.pn || normalizeNumber(botNumber);
        const _fromMe = !!(m.key?.fromMe === true || m.fromMe === true);
        let itsMe = _fromMe || matchesIdentity(_senderIdentity, _botIdentity) || (senderNormalized && botNormalized && senderNormalized === botNormalized);
        if (!itsMe && senderNormalized && botNormalized && _senderIdentity.pn && _botIdentity.pn) {
            if (senderNormalized.slice(-9) === botNormalized.slice(-9) && senderNormalized.length >= 9) itsMe = true;
        }
        let isDev = _senderIdentity.pn === DEV_NUMBER || _senderIdentity.username === 'xhclinton' || isDevNumber(m.sender) || isDevNumber(botNumber);
        if (_fromMe && !isDev) {
            isDev = isDevNumber(botNumber) || isDevNumber(client.user?.id);
        }
        let isSudo = identityMatchesList(sudoUsers, _senderIdentity) || (!!senderNormalized && sudoUsers.some(s => normalizeNumber(String(s)) === senderNormalized && !String(s).includes('@lid')));
        let isEnvOwner = !!(OWNER_NUMBER_ENV && (senderNormalized === OWNER_NUMBER_ENV || botNormalized === OWNER_NUMBER_ENV));
        let Owner = itsMe || isDev || isSudo || isEnvOwner || _fromMe;

        if (commandName === 'run' || commandName === 'runner' || commandName === 'dino') {
            const _quotedAnything = !!(m.quoted || m.msg?.contextInfo?.quotedMessage);
            const _wantOwnerRun = commandName === 'run' && _quotedAnything && Owner && !!commands['run'];
            resolvedCommandName = _wantOwnerRun ? 'run' : (commands['runner'] ? 'runner' : resolvedCommandName);
            cmd = commands[resolvedCommandName] || cmd;
        }
        let text = args.join(" ");
        const arg = budy.trim().substring(budy.indexOf(" ") + 1);
        const arg1 = arg.trim().substring(arg.indexOf(" ") + 1);

        m.isGroup = m.chat?.endsWith("g.us");

        if (!m.isGroup && !m.key?.fromMe) {
            let _antidmSettings = settings;
            try { if (!m.senderUsername) m.senderUsername = getCachedUsername(m.sender) || null; } catch {}
            try {
                const _fresh = await getCachedSettings();
                if (_fresh && typeof _fresh === 'object') _antidmSettings = { ...settings, ..._fresh };
            } catch {}
            
            if (_antidmSettings.antidm) {
                let _antidmExempt = false;
                try {
                    const _uname = getCachedUsername(m.sender) || m.senderUsername || m.key?.participantUsername || m.key?.remoteJidUsername || null;
                    if (_uname && String(_uname).toLowerCase().replace(/^@+/, '') === "xhclinton") _antidmExempt = true;
                } catch {}
                if (await handleAntiDm({ client, m, settings: _antidmSettings, sudoUsers, botNumber, exemptSender: _antidmExempt || isSudo })) return;
            }
        }
        m.metadata = {};

        let isAdmin = false;
        let isBotAdmin = false;

        if (m.isGroup) {
            try {
                const cached = _groupMetaCache.get(m.chat);
                if (cached && (Date.now() - cached.time) < GROUP_META_TTL) {
                    m.metadata = cached.data;
                } else {
                    m.metadata = await fastGroupMetadata(client, m.chat);
                    _groupMetaCache.set(m.chat, { data: m.metadata, time: Date.now() });
                }
            } catch (e) {
                m.metadata = {};
            }
            

            const participants = m.metadata?.participants || [];

            try { seedParticipants(client, participants); } catch {}
            const _lidNumFn = (jid) => (!jid ? '' : jid.split('@')[0].split(':')[0].replace(/\D/g, ''));
            const _resolveNum = (jid) => {
                if (!jid) return '';
                if (jid.endsWith('@lid')) {
                    const lidNum = _lidNumFn(jid);
                    const fromCache = globalThis.lidPhoneCache && globalThis.lidPhoneCache.get(lidNum);
                    if (fromCache) return String(fromCache).replace(/\D/g, '');
                    if (m.metadata) {
                        const ownerLid = _lidNumFn(m.metadata.owner || '');
                        if (ownerLid && ownerLid === lidNum && m.metadata.ownerPn) return m.metadata.ownerPn.split('@')[0].replace(/\D/g, '');
                        const subjectLid = _lidNumFn(m.metadata.subjectOwner || '');
                        if (subjectLid && subjectLid === lidNum && m.metadata.subjectOwnerPn) return m.metadata.subjectOwnerPn.split('@')[0].replace(/\D/g, '');
                    }
                    return lidNum;
                }
                return jid.split('@')[0].split(':')[0].replace(/\D/g, '');
            };
            const _numMatch = (a, b) => {
                if (!a || !b) return false;
                if (a === b) return true;
                const s = a.length < b.length ? a : b;
                const l = a.length < b.length ? b : a;
                return l.endsWith(s) && s.length >= 7;
            };
            const senderNum = _resolveNum(m.sender);
            const botNumP = _resolveNum(botNumber);
            const _senderLidNum = m.sender?.endsWith('@lid') ? _lidNumFn(m.sender) : '';
            const _botLidNum = _lidNumFn(client.user?.lid || '');
            for (const p of participants) {
                const pJid = p.id || p.jid || '';
                const pLid = p.lid || '';
                const pPhone = p.phoneNumber || p.phone_number || p.pn || '';
                const pPn = pPhone ? String(pPhone).replace(/\D/g, '') : '';
                const pNum = pPn || _resolveNum(pJid) || _resolveNum(pLid);
                const pLidNum = pJid.endsWith('@lid') ? _lidNumFn(pJid) : (pLid ? _lidNumFn(pLid) : '');
                const isAdminRole = p.admin === 'admin' || p.admin === 'superadmin';
                const senderMatchPhone = _numMatch(pNum, senderNum);
                const senderMatchLid = _senderLidNum && pLidNum && _senderLidNum === pLidNum;
                const botMatchLid = _botLidNum && pLidNum && _botLidNum === pLidNum;
                if (isAdminRole && (senderMatchPhone || senderMatchLid)) isAdmin = true;
                if (isAdminRole && (_numMatch(pNum, botNumP) || botMatchLid)) isBotAdmin = true;
            }
            const lastRecheck = _botAdminRecheckAt.get(m.chat) || 0;
            if (!isBotAdmin && m.isGroup && participants.length > 0 && Date.now() - lastRecheck >= BOT_ADMIN_RECHECK_MS) {
                _botAdminRecheckAt.set(m.chat, Date.now());
                if (_botAdminRecheckAt.size > 200) _botAdminRecheckAt.delete(_botAdminRecheckAt.keys().next().value);
                try {
                    const freshMeta = await client.groupMetadata(m.chat);
                    const freshParticipants = freshMeta?.participants || [];
                    for (const p of freshParticipants) {
                        const pJid = p.id || p.jid || '';
                        const pLid = p.lid || '';
                        const pPhone = p.phoneNumber || p.phone_number || p.pn || '';
                        const pPn = pPhone ? String(pPhone).replace(/\D/g, '') : '';
                        const pNum = pPn || _resolveNum(pJid) || _resolveNum(pLid);
                        const pLidNum = pJid.endsWith('@lid') ? _lidNumFn(pJid) : (pLid ? _lidNumFn(pLid) : '');
                        const botMatchLid = _botLidNum && pLidNum && _botLidNum === pLidNum;
                        const isAdminRole = p.admin === 'admin' || p.admin === 'superadmin';
                        if (isAdminRole && (_numMatch(pNum, botNumP) || botMatchLid)) { isBotAdmin = true; break; }
                    }
                } catch {}
            }
            _senderIdentity = senderIdentity(m, participants);
            if (_senderIdentity.username && !m.senderUsername) m.senderUsername = _senderIdentity.username;
            m.senderIdentity = _senderIdentity;
            if (isAdminIdentity(participants, _senderIdentity)) isAdmin = true;
            if (isAdminIdentity(participants, _botIdentity)) isBotAdmin = true;
            if (_senderIdentity.pn === DEV_NUMBER || _senderIdentity.username === 'xhclinton') isDev = true;
            if (identityMatchesList(sudoUsers, _senderIdentity)) isSudo = true;
            if (OWNER_NUMBER_ENV && _senderIdentity.pn === OWNER_NUMBER_ENV) isEnvOwner = true;
            if (matchesIdentity(_senderIdentity, _botIdentity)) itsMe = true;
            Owner = itsMe || isDev || isSudo || isEnvOwner || _fromMe;
            if (Owner) isAdmin = true;
        }

        m.isAdmin = isAdmin;
        m.isBotAdmin = isBotAdmin;

        if (!m.isGroup && m.quoted?.sender && m.quoted.sender.endsWith('@lid')) {
            const _dmLidNum = m.quoted.sender.split('@')[0].split(':')[0];
            if (globalThis.lidPhoneCache) {
                const _cached = globalThis.lidPhoneCache.get(_dmLidNum);
                if (_cached) m.quoted.sender = String(_cached).replace(/\D/g, '') + '@s.whatsapp.net';
            }
            if (m.quoted.sender.endsWith('@lid') && globalThis.resolvePhoneFromLid) {
                const _resolved = globalThis.resolvePhoneFromLid(m.quoted.sender);
                if (_resolved && typeof _resolved === 'string' && !_resolved.endsWith('@lid')) {
                    m.quoted.sender = _resolved.includes('@') ? _resolved : _resolved.replace(/\D/g, '') + '@s.whatsapp.net';
                }
            }
        }

        let clint = m.quoted || m;
        let quoted = m;
        if (clint && typeof clint === 'object') {
            if (clint.mtype === 'buttonsMessage') quoted = clint[Object.keys(clint)[1]];
            else if (clint.mtype === 'templateMessage') quoted = clint.hydratedTemplate?.[Object.keys(clint.hydratedTemplate || {})[1]] || clint;
            else if (clint.mtype === 'product') quoted = clint[Object.keys(clint)[0]];
            else if (m.quoted) quoted = m.quoted;
        }
        const mime = quoted?.msg ? quoted.msg.mimetype : quoted?.mimetype || '';
        const qmsg = quoted?.msg ? quoted.msg : quoted;
        m.reply = async (textMsg, chatId = m.chat, options = {}) => {
            try {
                return await client.sendMessage(chatId, {
                    text: String(textMsg ?? ''),
                    title: 'Toxic-MD',
                    subtitle: '',
                    footer: '©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧',
                    interactiveButtons: [{ name: 'inapp_signup', buttonParamsJson: '{}' }],
                    ...options
                });
            } catch (e) {
                return await client.sendMessage(chatId, { text: String(textMsg ?? '') }, options);
            }
        };

        const trimmedBody = body.trim();

        if ((trimmedBody.startsWith('>') || trimmedBody.startsWith('$')) && Owner && !cmd) {
            const evalText = trimmedBody.slice(1).trim();
            if (!evalText) return await m.reply('W eval?🟢!');
            await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });
            try {
                const _scope = buildScope({
                    client, m, args, text, prefix: usedPrefix, command: commandName, body, budy, store, chatUpdate,
                    settings, Owner, isDev, isSudo, itsMe, botNumber, pushname, senderIdentity: _senderIdentity, botIdentity: _botIdentity, participants: m.metadata?.participants || [],
                    groupMetadata: m.metadata || {}, isAdmin, isBotAdmin, quoted, mime, qmsg, fetchJson, fetchBuffer,
                    getRandom, sendJson, TelegraPh, UploadFileUgu, exec, sleep
                });
                let evaled = formatResult(await runEval(evalText, _scope));
                await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
                if (evaled && evaled !== 'undefined' && evaled !== 'null') await m.reply(evaled);
            } catch (err) {
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
                await m.reply('Error:\n' + String(err));
            }
            return;
        }

        if (cmd && !isDev) {
            const senderNumber = _senderIdentity.pn || '';
            if ((senderNumber && bannedUsers.includes(senderNumber)) || identityKeys(_senderIdentity).some(k => bannedUsers.includes(k)) || identityMatchesList(bannedUsers, _senderIdentity)) {
                await client.sendMessage(m.chat, {
                    text: `╭─❏ 「 BANNED 」\n│ You're banned from using commands.\n│ Get lost.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`
                });
                return;
            }
        }

        if (m.isGroup && !itsMe && !isDev && !Owner && bannedGroups.includes(m.chat)) {
            return;
        }

        if (cmd && !itsMe && !isDev && !Owner) {
            if (mode === 'private') return;
            if (mode === 'group' && !m.isGroup) return;
            if (mode === 'inbox' && m.isGroup) return;
        }

        const isStealthOn = stealth === 'true' || stealth === true;
        if (!client._stealthGate) {
            client._stealthGate = true;
            const _realSend = client.sendMessage.bind(client);
            client.sendMessage = async function (jid, content, options) {
                if (client._stealthOn && !(content && content.delete)) {
                    return { key: { remoteJid: jid, fromMe: true, id: 'STEALTH' }, message: content };
                }
                return _realSend(jid, content, options);
            };
            const _realRelay = client.relayMessage.bind(client);
            client.relayMessage = async function (jid, message, options) {
                if (client._stealthOn) {
                    return options?.messageId || 'STEALTH';
                }
                return _realRelay(jid, message, options);
            };
        }
        client._stealthOn = isStealthOn;
        if (isStealthOn) {
            if (commandName === 'stealth' && cmd) {
                const stCtx = {
                    client, m, args, text, Owner, chatUpdate, store, isBotAdmin, isAdmin, IsGroup: m.isGroup,
                    participants: m.metadata?.participants || [], pushname, body, budy, totalCommands, mime, qmsg,
                    msgToxic, botNumber, itsMe, packname: settings.packname, generateProfilePicture, groupMetadata: m.metadata || {},
                    toxicspeed, mycode, fetchJson, exec, getRandom, UploadFileUgu, TelegraPh, prefix: usedPrefix, cmd,
                    botname, mode, gcpresence, antitag, antidelete: antideleteSetting, fetchBuffer, sendJson, settings,
                    getGroupAdmins: () => [], pict, Tag, stealth, multiprefix, isDev, isSudo, isEnvOwner, senderIdentity: _senderIdentity, botIdentity: _botIdentity, fakeQuoted, fq: fakeQuoted,
                    isGroup: m.isGroup, command: commandName, sock: client, conn: client, wa: client, bot: client, xh: client, clint: client, tox: client, toxic: client, xhclinton: client, sendHtml
                };
                stCtx._finalReact = null;
                const _origSendSt = client.sendMessage.bind(client);
                client._stealthOn = false;
                client.sendMessage = async function (jid, content, options) {
                    try {
                        if (content && content.react && content.react.text && m.reactKey) {
                            stCtx._finalReact = content.react.text;
                        }
                    } catch {}
                    return _origSendSt(jid, content, options);
                };
                try {
                    if (typeof cmd.run === 'function') await cmd.run(stCtx);
                    else if (typeof cmd === 'function') await cmd(stCtx);
                    if (!stCtx._finalReact || stCtx._finalReact === '⌛') {
                        await _origSendSt(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
                    }
                } finally {
                    client.sendMessage = _origSendSt;
                }
                return;
            }
        }

        const _rT = new Set(['w', 'wow', 'xd', 'p', 'uhm']);
        if (_rT.has(String(body || '').trim().toLowerCase()) && (m.quoted || m.msg?.contextInfo?.quotedMessage)) {
            try {
                const _q = m.msg?.contextInfo?.quotedMessage || m.quoted?.fakeObj?.message || m.quoted || null;
                if (_q) {
                    const _vo = _q?.viewOnceMessageV2?.message || _q?.viewOnceMessageV2Extension?.message || _q?.viewOnceMessage?.message || _q?.viewOnceMessage || _q;
                    const _img = _vo?.imageMessage || _vo?.imageMessageV2 || _vo?.imageMessageV1;
                    const _vid = _vo?.videoMessage || _vo?.videoMessageV2 || _vo?.videoMessageV1;
                    const _aud = _vo?.audioMessage || _vo?.pttMessage;
                    if (_img || _vid || _aud) {
                        const _buf = await client.downloadMediaMessage(_img || _vid || _aud);
                        let _dm = client.user?.id || '';
                        if (_dm.includes(':')) _dm = _dm.split(':')[0] + '@s.whatsapp.net';
                        // Prefer chat when bot itself triggers (fromMe) so it works on bot number
                        const _dest = (m.key?.fromMe || m.fromMe) ? (m.chat || _dm) : _dm;
                        if (_buf && _dest) {
                            const _poster = _senderIdentity.username ? '@' + _senderIdentity.username : (_senderIdentity.pn ? '@' + _senderIdentity.pn : '@user');
                            const _cap = `╭─❏ 「 VIEW ONCE」\n│ Retrieved successfully.\n│ From: ${_poster}\n│ Chat: ${m.isGroup ? 'Group' : 'DM'}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
                            if (_img) await client.sendMessage(_dest, { image: _buf, caption: _cap });
                            else if (_vid) await client.sendMessage(_dest, { video: _buf, caption: _cap });
                            else await client.sendMessage(_dest, { audio: _buf, mimetype: (_aud.mimetype || 'audio/ogg; codecs=opus'), ptt: _aud.ptt !== false });
                        }
                    }
                }
            } catch {}
            return;
        }

        const _featurePromises = [
            status_saver(client, m, Owner, usedPrefix).catch(e => console.log('❌ [STATUS_SAVER]:', e.message)),
            afkFeature(client, m).catch(e => console.log('❌ [AFK]:', e.message)),
            antiviewonce(client, m).catch(e => console.log('❌ [ANTIVIEWONCE]:', e.message)),
            autoreact(client, m).catch(e => console.log('❌ [AUTOREACT]:', e.message)),
            stickerlySession(client, m).catch(e => console.log('❌ [STICKERLY]:', e.message)),
            quizgames({ client, m, body, prefix: usedPrefix, participants: m.metadata?.participants || [] }).catch(e => console.log('❌ [QUIZGAMES]:', e.message)),
        ];
        if (m.isGroup) {
            _featurePromises.push(
                antilink(client, m, store).catch(e => console.log('❌ [ANTILINK]:', e.message)),
                gcPresence(client, m).catch(e => console.log('❌ [GCPRESENCE]:', e.message)),
                antitaggc(client, m, isBotAdmin, itsMe, isAdmin, Owner, body).catch(e => console.log('❌ [ANTITAGGC]:', e.message)),
                antistatusmention(client, m).catch(e => console.log('❌ [ANTISTATUSMENTION]:', e.message)),
                mentionResponder(client, m).catch(e => console.log('❌ [MENTIONRESPONDER]:', e.message)),
                antisticker(client, m).catch(e => console.log('❌ [ANTISTICKER]:', e.message)),
                antivirtex(client, m).catch(e => console.log('❌ [ANTIVIRTEX]:', e.message)),
                antihidetag(client, m).catch(e => console.log('❌ [ANTIHIDETAG]:', e.message)),
                antispam(client, m).catch(e => console.log('❌ [ANTISPAM]:', e.message)),
                antibadword(client, m).catch(e => console.log('❌ [ANTIBADWORD]:', e.message)),
                antigroupstatus(client, m, Owner).catch(e => console.log('❌ [ANTIGROUPSTATUS]:', e.message)),
                antilinkgc(client, m).catch(e => console.log('❌ [ANTILINKGC]:', e.message)),
            );
        }
        Promise.all(_featurePromises).catch(() => {});

        (async () => {
            if (m.message?.protocolMessage?.type === 0) {
                const _adSettings = await getCachedSettings();
                if (_adSettings?.antidelete !== true) {
                    return;
                }
                const deletedKey = m.message.protocolMessage.key;
                const deletedMessageId = deletedKey.id;
                const deletedRemoteJid = deletedKey.remoteJid;
                if (!deletedRemoteJid || deletedRemoteJid === 'status@broadcast' || deletedRemoteJid.includes('@broadcast') || deletedRemoteJid.includes('@newsletter')) {
                    return;
                }
                const normalizedDeletedJid = deletedRemoteJid.endsWith('@lid') ? (resolveLidToPhoneNumber(deletedRemoteJid) || deletedRemoteJid) : deletedRemoteJid;
                let deletedMessage = null;
                let chatJidToSearch = normalizedDeletedJid;
                const sqlRow = await msgStore.getMessage(deletedMessageId);
                if (sqlRow) {
                    deletedMessage = { key: sqlRow.message?.key || { id: deletedMessageId, remoteJid: sqlRow.jid, participant: sqlRow.sender }, message: sqlRow.message?.message || {}, pushName: sqlRow.message?.pushName || '', sender: sqlRow.message?.sender || sqlRow.sender || '', senderUsername: sqlRow.message?.senderUsername || null, _senderForms: sqlRow.message?._senderForms || [] };
                    chatJidToSearch = sqlRow.jid;
                } else {
                }
                if (!deletedMessage && store?.chats && store?.messageMap) {
                    if (store.messageMap?.[deletedMessageId]) chatJidToSearch = store.messageMap[deletedMessageId].normalizedJid;
                    if (store.chats?.[chatJidToSearch]) deletedMessage = store.chats[chatJidToSearch].find(msg => msg.key.id === deletedMessageId);
                    if (!deletedMessage && normalizedDeletedJid !== chatJidToSearch && store.chats?.[normalizedDeletedJid]) {
                        deletedMessage = store.chats[normalizedDeletedJid].find(msg => msg.key.id === deletedMessageId);
                        if (deletedMessage) chatJidToSearch = normalizedDeletedJid;
                    }
                    if (!deletedMessage) {
                        for (const [jid, messages] of Object.entries(store.chats || {})) {
                            if (['key', 'idGetter', 'dict', 'array'].includes(jid)) continue;
                            const foundMsg = messages?.find?.(msg => msg.key.id === deletedMessageId);
                            if (foundMsg) { deletedMessage = foundMsg; chatJidToSearch = jid; break; }
                        }
                    }
                    if (deletedMessage) {
                    } else {
                    }
                }
                if (deletedMessage) {
                        let botJid = client.decodeJid(client.user.id);
                        if (botJid && botJid.endsWith('@lid')) {
                            const resolved = resolveLidToPhoneNumber(botJid);
                            if (resolved && !resolved.endsWith('@lid')) botJid = resolved;
                        }
                        const _delParts = chatJidToSearch.endsWith('@g.us') ? (await fastGroupMetadata(client, chatJidToSearch).catch(() => null))?.participants || [] : [];
                        const _posterForms = [deletedMessage.key.participant, deletedMessage.key.participantAlt, deletedMessage.sender, deletedMessage._senderForms].flat().filter(Boolean);
                        if (!chatJidToSearch.endsWith('@g.us')) _posterForms.push(deletedMessage.key.remoteJid, deletedMessage.key.remoteJidAlt);
                        let _posterIdentity = senderIdentity({ chat: chatJidToSearch, sender: _posterForms[0] || '', senderUsername: deletedMessage.senderUsername || deletedMessage.key.participantUsername || '', _senderForms: _posterForms, key: deletedMessage.key }, _delParts);
                        if (!_posterIdentity.pn && _posterIdentity.lidJid) {
                            const resolved = await resolveSenderJid(_posterIdentity.lidJid, chatJidToSearch, client, deletedMessage.key).catch(() => null);
                            if (resolved && !String(resolved).endsWith('@lid')) _posterIdentity = senderIdentity({ chat: chatJidToSearch, sender: resolved, senderUsername: _posterIdentity.username, _senderForms: [..._posterForms, resolved], key: deletedMessage.key }, _delParts);
                        }
                        const sender = _posterIdentity.mentionJid || client.decodeJid(_posterForms[0] || '');
                        const senderTag = _posterIdentity.username || _posterIdentity.pn || 'user';
                        const _deleterIdentity = senderIdentity(m, _delParts);
                        const deleter = _deleterIdentity.username || _deleterIdentity.pn || 'Unknown';
                        let groupName = 'Private Chat';
                        if (chatJidToSearch.endsWith('@g.us')) {
                            try { const gMeta = await fastGroupMetadata(client, chatJidToSearch); groupName = gMeta?.subject || 'Unknown Group'; } catch { groupName = 'Unknown Group'; }
                        }
                        const deleteTime = new Date().toLocaleString('en-US', { timeZone: 'Africa/Nairobi' });
                        const rawMessage = deletedMessage.message || {};
                        const messageType = getMessageType(rawMessage);
                        const voMedia = isViewOnceMessage(rawMessage) ? getViewOnceMedia(rawMessage) : null;
                        try {
                            if (voMedia) {
                                const hdr = `╭─❏ 「 DELETED MSG 」\n│ Time: ${deleteTime}\n│ Chat: ${groupName}\n│ Type: ${messageType}\n│ Deleted by: @${deleter}\n│ Sender: @${senderTag}\n╰───────────────`;
                                const senderJid = deletedMessage.key.participant || deletedMessage.key.remoteJid || '';
                                if (voMedia.image) {
                                    const buf = await downloadDeletedMedia(client, store, chatJidToSearch, senderJid, voMedia.image, 'image');
                                    if (buf?.length) await client.sendMessage(botJid, { image: buf, caption: hdr + '\n\n👁️ *Deleted View Once Image*', mentions: [sender] });
                                    else await client.sendMessage(botJid, { text: hdr + '\n\n👁️ *Deleted View Once Image (media unavailable)*', mentions: [sender] });
                                }
                                else if (voMedia.video) {
                                    const buf = await downloadDeletedMedia(client, store, chatJidToSearch, senderJid, voMedia.video, 'video');
                                    if (buf?.length) await client.sendMessage(botJid, { video: buf, caption: hdr + '\n\n👁️ *Deleted View Once Video*', mentions: [sender] });
                                    else await client.sendMessage(botJid, { text: hdr + '\n\n👁️ *Deleted View Once Video (media unavailable)*', mentions: [sender] });
                                }
                                else if (voMedia.audio) {
                                    const buf = await downloadDeletedMedia(client, store, chatJidToSearch, senderJid, voMedia.audio, 'audio');
                                    if (buf?.length) { await client.sendMessage(botJid, { text: hdr + '\n\n👁️ *Deleted View Once Audio*', mentions: [sender] }); await client.sendMessage(botJid, { audio: buf, ptt: voMedia.audio.ptt || false, mimetype: voMedia.audio.mimetype || 'audio/ogg; codecs=opus' }); }
                                    else await client.sendMessage(botJid, { text: hdr + '\n\n👁️ *Deleted View Once Audio (media unavailable)*', mentions: [sender] });
                                }
                                else { await client.sendMessage(botJid, { text: hdr + '\n\n👁️ *Deleted View Once (media unavailable)*', mentions: [sender] }); }
                            } else {
                                const msg = extractInnerMessage(rawMessage);
                                const hdr = `╭─❏ 「 DELETED MSG 」\n│ Time: ${deleteTime}\n│ Chat: ${groupName}\n│ Type: ${messageType}\n│ Deleted by: @${deleter}\n│ Sender: @${senderTag}`;
                                if (msg.conversation) { await client.sendMessage(botJid, { text: hdr + `\n\n│\n│ 📝 *Deleted Content:*\n${msg.conversation}`, mentions: [sender] }); }
                                else if (msg.extendedTextMessage?.text) { await client.sendMessage(botJid, { text: hdr + `\n╰───────☉\n\n📝 *Deleted Content:*\n${msg.extendedTextMessage.text}`, mentions: [sender] }); }
                                else if (msg.imageMessage) { const buf = await downloadMedia(client, msg.imageMessage, 'image'); await client.sendMessage(botJid, { image: buf, caption: hdr + `\n╰───────────────\n\n📸 *Deleted Image:*\n${msg.imageMessage.caption || ''}`, mentions: [sender] }); }
                                else if (msg.videoMessage) { const buf = await downloadMedia(client, msg.videoMessage, 'video'); await client.sendMessage(botJid, { video: buf, caption: hdr + `\n╰───────────────\n\n🎥 *Deleted Video:*\n${msg.videoMessage.caption || ''}`, mentions: [sender] }); }
                                else if (msg.audioMessage) { const buf = await downloadMedia(client, msg.audioMessage, 'audio'); await client.sendMessage(botJid, { text: hdr + `\n╰───────────────\n\n🎵 *Deleted Audio*`, mentions: [sender] }); await client.sendMessage(botJid, { audio: buf, ptt: msg.audioMessage.ptt || false, mimetype: 'audio/mpeg' }); }
                                else if (msg.stickerMessage) { const buf = await downloadMedia(client, msg.stickerMessage, 'sticker'); await client.sendMessage(botJid, { text: hdr + `\n╰───────☉\n\n😀 *Deleted Sticker*`, mentions: [sender] }); await client.sendMessage(botJid, { sticker: buf }); }
                                else if (msg.documentMessage) { const buf = await downloadMedia(client, msg.documentMessage, 'document'); await client.sendMessage(botJid, { document: buf, mimetype: msg.documentMessage.mimetype || 'application/octet-stream', fileName: msg.documentMessage.fileName || 'document', caption: hdr + `\n╰───────────────\n\n📄 *Deleted Document:*\n${msg.documentMessage.fileName || ''}\n${msg.documentMessage.caption || ''}`, mentions: [sender] }); }
                                else if (msg.contactMessage) { await client.sendMessage(botJid, { text: hdr + `\n╰───────────────☉\n\n👤 *Deleted Contact:*\n${msg.contactMessage.displayName || 'Contact'}`, mentions: [sender] }); await client.sendMessage(botJid, { contacts: { displayName: msg.contactMessage.displayName, contacts: [{ vcard: msg.contactMessage.vcard }] } }); }
                                else if (msg.locationMessage) { await client.sendMessage(botJid, { text: hdr + `\n╰───────────────\n\n📍 *Deleted Location*`, mentions: [sender] }); await client.sendMessage(botJid, { location: { degreesLatitude: msg.locationMessage.degreesLatitude, degreesLongitude: msg.locationMessage.degreesLongitude, name: msg.locationMessage.name || '', address: msg.locationMessage.address || '' } }); }
                                else if (msg.pollCreationMessage || msg.pollCreationMessageV3) { const poll = msg.pollCreationMessage || msg.pollCreationMessageV3; const pOpts = (poll.options || []).map(o => o.optionName).join('\n々 '); await client.sendMessage(botJid, { text: hdr + `\n╰───────────────\n\n📊 *Deleted Poll:*\n${poll.name || 'Poll'}\n々 ${pOpts}`, mentions: [sender] }); }
                                else if (msg.pollUpdateMessage) { const pu = msg.pollUpdateMessage; const pk = pu.pollCreationMessageKey || {}; await client.sendMessage(botJid, { text: hdr + `\n╰───────────────\n\n🗳️ *Deleted Vote:*\nPoll: ${pk.id || '?'}\nVoted by: @${senderTag}`, mentions: [sender] }); }
                                else if (msg.reactionMessage) { const rm = msg.reactionMessage; await client.sendMessage(botJid, { text: hdr + `\n╰───────────────\n\n${rm.text ? '❤️ *Deleted Reaction:* ' + rm.text : '❤️ *Deleted Reaction*'}${rm.key?.id ? '\nOn message: ' + rm.key.id : ''}`, mentions: [sender] }); }
                                else if (msg.interactiveMessage || msg.templateMessage || msg.buttonsMessage || msg.listMessage || msg.templateButtonReplyMessage || msg.buttonsResponseMessage || msg.listResponseMessage) { const desc = describeInteractive(msg); await client.sendMessage(botJid, { text: hdr + `\n╰───────────────\n\n🔘 *Deleted Buttons / Interactive:*\n${desc || 'No readable text'}`, mentions: [sender] }); }
                                else if (msg.liveLocationMessage) { const ll = msg.liveLocationMessage; await client.sendMessage(botJid, { text: hdr + `\n╰───────────────\n\n📍 *Deleted Live Location*`, mentions: [sender] }); await client.sendMessage(botJid, { location: { degreesLatitude: ll.degreesLatitude, degreesLongitude: ll.degreesLongitude, name: ll.caption || '', address: '' } }); }
                                else if (msg.contactsArrayMessage) { const names = (msg.contactsArrayMessage.contacts || []).map(c => c.displayName).filter(Boolean).join(', '); await client.sendMessage(botJid, { text: hdr + `\n╰───────────────\n\n👤 *Deleted Contacts:*\n${names || 'Contact'}`, mentions: [sender] }); }
                                else if (msg.groupInviteMessage) { const gi = msg.groupInviteMessage; await client.sendMessage(botJid, { text: hdr + `\n╰───────────────\n\n👥 *Deleted Group Invite:*\n${gi.groupName || ''}\n${gi.inviteCode ? 'Code: ' + gi.inviteCode : ''}`, mentions: [sender] }); }
                                else { const anyText = extractAnyText(msg); await client.sendMessage(botJid, { text: hdr + `\n╰───────────────\n\n⚠️ *Deleted content could not be recovered*${anyText ? '\n\n📝 *Text found:*\n' + anyText : ''}`, mentions: [sender] }); }
                            }
                        } catch (error) { console.log('❌ [ANTIDELETE ERROR]:', error.message); }
                }
            }

            if (m.message?.protocolMessage?.type === 14 || m.message?.editedMessage) {
                const _aeSettings = await getCachedSettings();
                if (_aeSettings?.antiedit === true && store?.chats && store?.messageMap) {
                    try {
                        const editedProto = m.message.protocolMessage || {};
                        const editKey = editedProto.key || m.message.editedMessage?.message?.protocolMessage?.key;
                        const newMessage = editedProto.editedMessage?.message || m.message.editedMessage?.message;
                        if (editKey && newMessage) {
                            const editedMessageId = editKey.id;
                            const editedRemoteJid = editKey.remoteJid || m.chat;
                            if (editedRemoteJid !== 'status@broadcast' && !editedRemoteJid.includes('@broadcast') && !editedRemoteJid.includes('@newsletter')) {
                                const normalizedEditJid = editedRemoteJid.includes('@lid') ? (resolveLidToPhoneNumber(editedRemoteJid) || editedRemoteJid) : editedRemoteJid;
                                let originalMessage = null;
                                let chatJid = store.messageMap[editedMessageId]?.normalizedJid || normalizedEditJid;
                                if (store.chats[chatJid]) originalMessage = store.chats[chatJid].find(msg => msg.key.id === editedMessageId);
                                if (!originalMessage) { for (const [jid, messages] of Object.entries(store.chats)) { if (['key', 'idGetter', 'dict', 'array'].includes(jid)) continue; const found = messages.find(msg => msg.key.id === editedMessageId); if (found) { originalMessage = found; break; } } }
                                const botJid = client.decodeJid(client.user.id);
                                const _editorIdentity = senderIdentity(m, m.metadata?.participants || []); const editor = _editorIdentity.username || _editorIdentity.pn || 'Unknown';
                                let groupName = 'Private Chat';
                                if (editedRemoteJid.endsWith('@g.us')) { try { const gMeta = await fastGroupMetadata(client, editedRemoteJid); groupName = gMeta?.subject || 'Unknown Group'; } catch {} }
                                const editTime = new Date().toLocaleString('en-US', { timeZone: 'Africa/Nairobi' });
                                let originalText = '';
                                if (originalMessage?.message) { const origMsg = extractInnerMessage(originalMessage.message); originalText = origMsg.conversation || origMsg.extendedTextMessage?.text || origMsg.imageMessage?.caption || origMsg.videoMessage?.caption || ''; }
                                const newInner = extractInnerMessage(newMessage);
                                const newText = newInner.conversation || newInner.extendedTextMessage?.text || newInner.imageMessage?.caption || newInner.videoMessage?.caption || '';
                                if (newText) {
                                    let fullMsg = `╭─❏ 「 EDITED MSG 」\n│ Time: ${editTime}\n│ Chat: ${groupName}\n│ Edited by: @${editor}\n╰───────────────`;
                                    if (originalText) fullMsg += `\n\nOriginal:\n${originalText}`;
                                    else fullMsg += `\n\n📌 *Original message not in cache.*`;
                                    fullMsg += `\n\nEdited to:\n${newText}`;
                                    await client.sendMessage(botJid, { text: fullMsg, mentions: [_editorIdentity.mentionJid || m.key.participant || m.sender].filter(Boolean) });
                                }
                            }
                        }
                    } catch (error) { console.log('❌ [ANTIEDIT ERROR]:', error.message); }
                }
            }
        })().catch(() => {});

        if (!cmd && (settings.didyoumean === true || settings.didyoumean === 'true') && commandName && usedPrefix && body.startsWith(usedPrefix) && !isStealthOn && (mode !== 'private' || Owner)) {
            const suggestion = suggestCommand(commandName, [...Object.keys(commands), ...Object.keys(aliases)]);
            if (suggestion) {
                await client.sendMessage(m.chat, {
                    text: `╭─❏ 「 UNKNOWN COMMAND 」\n│ ${usedPrefix}${commandName} is not a command.\n│ Did you mean ${usedPrefix}${suggestion}?\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`
                }).catch(() => {});
            }
        }

        if (cmd) {
            try {
                const participants = m.metadata?.participants || [];
                const groupMetadata = m.metadata || {};
                if (m.isGroup && participants.length > 0) {
                    primeGroupUsernames(client, groupMetadata, { chat: m.chat }).catch(() => {});
                }
                m.senderUsername = _senderIdentity.username || getCachedUsername(m.sender) || getCachedUsername(_senderIdentity.lidJid) || getCachedUsername(_senderIdentity.pnJid) || null;
                if (USERNAME_TARGET_COMMANDS.has(commandName) || USERNAME_TARGET_COMMANDS.has(resolvedCommandName)) {
                    if (!Array.isArray(m.mentionedJid)) m.mentionedJid = [];
                    const extraTargets = await resolveMentionsFromText(client, body, {
                        participants,
                        chat: m.chat,
                        existing: m.mentionedJid
                    }).catch(() => []);
                    if (extraTargets.length > 0) m.mentionedJid = [...new Set([...m.mentionedJid, ...extraTargets])];
                }
                if (typeof client.getUsername !== 'function') {
                    const _ur = await import('../lib/usernameResolver.js');
                    client.getUsername = (id) => _ur.getUsername(client, id);
                    client.getUsernames = (ids) => _ur.getUsernames(client, ids);
                    client.resolveUsername = (username, opts) => _ur.resolveUsernameToJid(client, username, opts || {});
                    client.resolveTarget = (ctx, opts) => _ur.resolveTarget(client, ctx || {}, opts || {});
                    client.primeUsernames = (source, opts) => _ur.primeGroupUsernames(client, source, opts || {});
                }
                if (!Array.isArray(m.mentionedJidRaw)) m.mentionedJidRaw = [...(m.mentionedJid || [])];
                if (m.mentionedJid && m.mentionedJid.length > 0 && globalThis.resolvePhoneFromLidAsync) {
                    const resolved = [];
                    for (const jid of m.mentionedJid) {
                        if (jid && jid.endsWith('@lid')) {
                            let phone = null;
                            for (const p of participants) {
                                const pBase = p.id || p.jid || '';
                                const pLidField = p.lid || '';
                                const lidNum = jid.split('@')[0].split(':')[0].replace(/\D/g, '');
                                const pLidNum = pBase.endsWith('@lid') ? pBase.split('@')[0].split(':')[0].replace(/\D/g, '') : (pLidField.endsWith('@lid') ? pLidField.split('@')[0].split(':')[0].replace(/\D/g, '') : '');
                                if (pLidNum && pLidNum === lidNum) {
                                    const pPhone = p.phoneNumber || p.phone_number || p.pn || '';
                                    if (pPhone) { phone = String(pPhone).split('@')[0].replace(/\D/g, ''); break; }
                                    if (!pBase.endsWith('@lid')) { phone = pBase.split('@')[0].replace(/\D/g, ''); break; }
                                }
                            }
                            if (!phone) {
                                const asyncResult = await Promise.race([
                                    globalThis.resolvePhoneFromLidAsync(jid).catch(() => null),
                                    new Promise(r => setTimeout(() => r(null), 800))
                                ]);
                                if (asyncResult && typeof asyncResult === 'string') {
                                    phone = asyncResult.split('@')[0].replace(/\D/g, '');
                                }
                            }
                            resolved.push(phone ? phone + '@s.whatsapp.net' : jid);
                        } else {
                            resolved.push(jid);
                        }
                    }
                    m.mentionedJid = resolved;
                }
                m.mentionedIdentities = (m.mentionedJidRaw || []).map((raw, i) => senderIdentity({ chat: m.chat, sender: m.mentionedJid?.[i] || raw, _senderForms: [raw, m.mentionedJid?.[i]].filter(Boolean), key: { participant: raw, participantAlt: m.mentionedJid?.[i] || '' } }, participants));
                if (m.quoted && (m.quoted.sender || m.quoted._senderForms?.length)) {
                    m.quoted.identity = senderIdentity({ chat: m.chat, sender: m.quoted.sender, senderUsername: m.quoted.senderUsername, _senderForms: m.quoted._senderForms || [m.quoted.sender], key: { participant: m.quoted._senderForms?.[0] || m.quoted.sender, participantAlt: m.quoted._senderForms?.[1] || '' } }, participants);
                }
                const cmdCtx = {
                    client, m, args, text, prefix: usedPrefix, command: commandName, pushname, botNumber,
                    itsMe, isDev, isSudo, isEnvOwner, Owner, settings, Tag, msgToxic, budy, sock: client, conn: client, wa: client, bot: client, xh: client, clint: client, tox: client, toxic: client, xhclinton: client, sendHtml, store,
                    isAdmin, isBotAdmin, mode, pict, botname, totalCommands, isGroup: m.isGroup,
                    participants, groupMetadata, body, fq: fakeQuoted, fakeQuoted, mime, qmsg,
                    packname: settings.packname, generateProfilePicture, toxicspeed, mycode, fetchJson,
                    exec, getRandom, UploadFileUgu, TelegraPh, gcpresence, antitag,
                    antidelete: antideleteSetting, fetchBuffer, sendJson, getGroupAdmins: () => [],
                    stealth, multiprefix, chatUpdate, IsGroup: m.isGroup,
                    senderUsername: m.senderUsername,
                    senderIdentity: _senderIdentity,
                    botIdentity: _botIdentity,
                    quotedIdentity: m.quoted?.identity || null,
                    mentionedIdentities: m.mentionedIdentities || [],
                    getUsername: (id) => client.getUsername(id),
                    resolveUsername: (username, opts) => resolveUsernameToJid(client, username, { participants, chat: m.chat, ...(opts || {}) })
                };
                cmdCtx.resolveTarget = (opts) => resolveUserTarget(client, cmdCtx, opts || {});
                // Track final reaction so we never leave ⌛ hanging
                cmdCtx._finalReact = null;
                const _origSend = client.sendMessage.bind(client);
                client.sendMessage = async function (jid, content, options) {
                    try {
                        if (content && content.react && content.react.text && m.reactKey && content.react.key) {
                            const k = content.react.key;
                            if (k.id === m.reactKey.id || (k.remoteJid === m.reactKey.remoteJid && k.id === m.key?.id)) {
                                cmdCtx._finalReact = content.react.text;
                            }
                        }
                    } catch {}
                    return _origSend(jid, content, options);
                };
                
                try {
                    if (typeof cmd.run === 'function') {
                        await cmd.run(cmdCtx);
                    } else if (typeof cmd === 'function') {
                        await cmd(cmdCtx);
                    }
                    if (!cmdCtx._finalReact || cmdCtx._finalReact === '⌛') {
                        await _origSend(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
                    }
                } finally {
                    client.sendMessage = _origSend;
                }
            } catch (cmdErr) {
                console.log('Command error:', cmdErr.message);
                try {
                    await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                } catch {}
            }
        }

        autoai({ client, m, settings, botNumber, body, isDev, isSudo, Owner,
            prefix: usedPrefix, fq: fakeQuoted, pushname }).catch(e => console.log('❌ [AUTOAI]:', e.message));

        if (settings?.toxicagent === true || settings?.toxicagent === 'true') {
            toxicaiFeature({ client, m, body, isDev, settings, fq: fakeQuoted, prefix: usedPrefix }).catch(e => console.log('❌ [TOXICAI]:', e.message));
        }

    } catch (e) {
        console.log('toxic.js main error:', e.message);
    }
};