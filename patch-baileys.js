import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import path from 'path';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const baileysBase = path.join(__dirname, 'node_modules', '@whiskeysockets', 'baileys', 'lib', 'Socket');
const baileysTypes = path.join(__dirname, 'node_modules', '@whiskeysockets', 'baileys', 'lib', 'Types');

const eventBufferPath = path.join(__dirname, 'node_modules', '@whiskeysockets', 'baileys', 'lib', 'Utils', 'event-buffer.js');

if (fs.existsSync(eventBufferPath)) {
    let eventBuffer = fs.readFileSync(eventBufferPath, 'utf8');
    if (!eventBuffer.includes('const stringifyMessageKey = (key) => key ?')) {
        const oldFn = "const stringifyMessageKey = (key) => `${key.remoteJid},${key.id},${key.fromMe ? '1' : '0'}`;";
        const newFn = "const stringifyMessageKey = (key) => key ? `${key.remoteJid},${key.id},${key.fromMe ? '1' : '0'}` : `null,${Date.now()}-${Math.random().toString(36).slice(2)},0`;";
        if (eventBuffer.includes(oldFn)) {
            eventBuffer = eventBuffer.replace(oldFn, newFn);
            fs.writeFileSync(eventBufferPath, eventBuffer);
        }
    }
}

const messagesRecvPath = path.join(baileysBase, 'messages-recv.js');

if (fs.existsSync(messagesRecvPath)) {
    let recv = fs.readFileSync(messagesRecvPath, 'utf8');
    let changed = false;
    if (!recv.includes('__PLACEHOLDER_CACHE_FIX__')) {
        const destructureOld = 'fetchAccountReachoutTimelock, placeholderResendCache, userDevicesCache';
        if (recv.includes(destructureOld)) {
            recv = recv.replace(destructureOld, 'fetchAccountReachoutTimelock, userDevicesCache');
            const anchor = '    const getLIDForPN = signalRepository.lidMapping.getLIDForPN.bind(signalRepository.lidMapping);';
            const cacheDecl = '    const placeholderResendCache = sock.placeholderResendCache || config.placeholderResendCache || new NodeCache({ stdTTL: DEFAULT_CACHE_TTLS.MSG_RETRY, useClones: false }); /* __PLACEHOLDER_CACHE_FIX__ */\n    config.placeholderResendCache = placeholderResendCache;\n' + anchor;
            if (recv.includes(anchor)) {
                recv = recv.replace(anchor, cacheDecl);
                changed = true;
            }
        }
    }
    const ownBranchNew = "                        if (msg.key.fromMe) {\n                            if (String(msg.key.remoteJid || '').endsWith('@g.us')) {\n                                logger.info({ key: msg.key }, 'undecryptable own group message, requesting placeholder resend __OWN_GROUP_PLACEHOLDER_PATCH__');\n                                requestPlaceholderResend(msg.key).then((r) => logger.info({ key: msg.key, requestId: r || null }, 'placeholder resend requested')).catch((e) => logger.warn({ err: e, key: msg.key }, 'placeholder resend request failed'));\n                                const ownParticipant = msg.key.participant || authState.creds.me?.lid || '';\n                                if (ownParticipant && typeof assertSessions === 'function') {\n                                    assertSessions([ownParticipant], false).then((fetched) => logger.info({ key: msg.key, ownParticipant, fetched: !!fetched }, 'own sender session assert done')).catch((e) => logger.warn({ err: e, key: msg.key }, 'own sender session assert failed'));\n                                }\n                            }\n                            logger.debug({ key: msg.key }, 'undecryptable fromMe message: acking without a retry receipt');";
    if (!recv.includes('own sender session assert done')) {
        const ownBranchOld = "                        if (msg.key.fromMe) {\n                            if (String(msg.key.remoteJid || '').endsWith('@g.us')) {\n                                logger.info({ key: msg.key }, 'undecryptable own group message, requesting placeholder resend __OWN_GROUP_PLACEHOLDER_PATCH__');\n                                requestPlaceholderResend(msg.key).catch((e) => logger.warn({ err: e, key: msg.key }, 'placeholder resend request failed'));\n                            }\n                            logger.debug({ key: msg.key }, 'undecryptable fromMe message: acking without a retry receipt');";
        const plainBranch = "                        if (msg.key.fromMe) {\n                            logger.debug({ key: msg.key }, 'undecryptable fromMe message: acking without a retry receipt');";
        if (recv.includes(ownBranchOld)) {
            recv = recv.replace(ownBranchOld, ownBranchNew);
            changed = true;
        } else if (recv.includes(plainBranch)) {
            recv = recv.replace(plainBranch, ownBranchNew);
            changed = true;
        }
    }
    if (changed) fs.writeFileSync(messagesRecvPath, recv);
}
