import { getGroupSettings, addWarn, resetWarn, getWarnLimit, getTrustedLinks } from '../database/config.js';
import { resolveTargetJid } from '../lib/lidResolver.js';

const DEV_NUMBER = '254114885159';

const _num = (jid) => (jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');

const _idSet = (p) => {
    const ids = new Set();
    for (const v of [p.phoneNumber, p.phone_number, p.pn, p.id, p.jid, p.lid]) {
        const n = _num(v || '');
        if (n) ids.add(n);
    }
    return ids;
};

const isDevJid = (jid) => _num(jid) === DEV_NUMBER;

const fmt = (msg) => `╭─❏ 「 ANTILINK 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

function extractDomains(text) {
    const domains = [];
    const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+|[a-z0-9.-]+\.[a-z]{2,6}(\/[^\s]*)?)/gi;
    const matches = text.match(urlRegex) || [];
    for (const m of matches) {
        try {
            const u = m.startsWith('http') ? new URL(m) : new URL('https://' + m);
            domains.push(u.hostname.replace(/^www\./, '').toLowerCase());
        } catch {
            domains.push(m.toLowerCase().replace(/^www\./, '').split('/')[0]);
        }
    }
    return domains;
}

export default async (client, m) => {
    try {
        if (!m || !m.chat || !m.chat.endsWith('@g.us')) return;
        if (m.key?.fromMe) return;
        if (isDevJid(m.sender)) return;

        const groupSettings = await getGroupSettings(m.chat);
        const antilinkMode = (groupSettings.antilink || 'off').toLowerCase();
        if (antilinkMode === 'off') return;

        const msg = m.message || {};
        const innerMsg = msg.extendedTextMessage || msg.imageMessage || msg.videoMessage ||
            msg.documentMessage || msg.audioMessage || msg.stickerMessage || null;
        const contextInfo = (typeof innerMsg === 'object' && innerMsg?.contextInfo) || msg.contextInfo || null;
        const isForwarded = contextInfo?.isForwarded === true;
        const forwardingScore = contextInfo?.forwardingScore || 0;
        const originJid = contextInfo?.remoteJid || '';
        const isChannelForward = isForwarded && (forwardingScore >= 1 || originJid.endsWith('@newsletter'));

        const text = (m.text || msg.conversation || msg.extendedTextMessage?.text ||
            msg.imageMessage?.caption || msg.videoMessage?.caption ||
            msg.documentMessage?.caption || '').toLowerCase();
        const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+|[a-z0-9.-]+\.[a-z]{2,6}(\/[^\s]*)?)/gi;
        const hasPreview = msg.extendedTextMessage?.matchedText || msg.extendedTextMessage?.canonicalUrl;
        const hasLink = urlRegex.test(text) || !!hasPreview;

        if (!isChannelForward && !hasLink) return;

        if (hasLink && !isChannelForward) {
            try {
                const ownCode = await client.groupInviteCode(m.chat);
                const ownLink = `https://chat.whatsapp.com/${ownCode}`;
                const rawText = m.text || msg.conversation || msg.extendedTextMessage?.text || '';
                if (rawText.includes(ownLink) || rawText.includes(ownCode)) return;
            } catch {}
        }

        if (hasLink && !isChannelForward) {
            try {
                const trustedDomains = await getTrustedLinks(m.chat);
                if (trustedDomains && trustedDomains.length > 0) {
                    const msgDomains = extractDomains(text);
                    const previewDomain = hasPreview
                        ? (() => {
                            try { return new URL(hasPreview).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
                        })()
                        : '';
                    const allDomains = msgDomains.concat(previewDomain ? [previewDomain] : []);
                    if (allDomains.length > 0 && allDomains.every(d => trustedDomains.some(t => d === t || d.endsWith('.' + t)))) {
                        return;
                    }
                }
            } catch {}
        }

        const groupMetadata = await client.groupMetadata(m.chat);
        const sender = resolveTargetJid(m.sender, groupMetadata.participants);

        if (!sender) return;

        const senderNum = _num(sender);
        const senderIds = new Set([senderNum, _num(m.sender), _num(m.key?.participant), _num(m.key?.participantAlt)].filter(Boolean));
        const botIds = new Set([_num(client.user?.id), _num(client.user?.lid)].filter(Boolean));

        const isAdmin = groupMetadata.participants.some(p => {
            if (p.admin !== 'admin' && p.admin !== 'superadmin') return false;
            const ids = _idSet(p);
            return [...senderIds].some(n => ids.has(n));
        });
        const isBotAdmin = groupMetadata.participants.some(p => {
            if (p.admin !== 'admin' && p.admin !== 'superadmin') return false;
            const ids = _idSet(p);
            return [...botIds].some(n => ids.has(n));
        });

        const username = senderNum || sender.split('@')[0];
        const reason = isChannelForward ? '📡 Channel forward' : '🔗 Link detected';

        if (isAdmin) return;

        if (!isBotAdmin) {
            await client.sendMessage(m.chat, {
                text: fmt(`@${username} sent a link.\nMake me admin so I can actually do something about it. 😤`),
                mentions: [sender] });
            return;
        }

        try {
            await client.sendMessage(m.chat, {
                delete: {
                    remoteJid: m.chat,
                    fromMe: false,
                    id: m.key.id,
                    participant: m.key.participant || m.sender
                }
            });
        } catch (e) {
        }

        if (antilinkMode === 'delete' || antilinkMode === 'on') {
            await client.sendMessage(m.chat, {
                text: fmt(`🚫 @${username}, links are not allowed here.\n│ Message deleted.`),
                mentions: [sender]
            });
            return;
        }

        if (antilinkMode === 'kick') {
            try {
                await client.groupParticipantsUpdate(m.chat, [sender], 'remove');
                await client.sendMessage(m.chat, {
                    text: fmt(`🚨 @${username} KICKED!\n│ Reason: links are not allowed here.\n│ Kick mode — zero tolerance. 😈`),
                    mentions: [sender]
                });
            } catch (e) {
            }
            return;
        }

        const MAX_WARNS = await getWarnLimit(m.chat);
        const newCount = await addWarn(m.chat, username);
        const remaining = MAX_WARNS - newCount;

        if (newCount >= MAX_WARNS) {
            await resetWarn(m.chat, username);
            try { await client.groupParticipantsUpdate(m.chat, [sender], 'remove'); } catch {}
            await client.sendMessage(m.chat, {
                text: fmt(`🚨 @${username} KICKED!\n│ Reason: links are not allowed here\n│ Warns: ${newCount}/${MAX_WARNS}\n│ That's it. Get out. 😈\n│ Warn count wiped clean.`),
                mentions: [sender]
            });
            return;
        }

        await client.sendMessage(m.chat, {
            text: fmt(`⚠️ @${username}, warned!\n│ Reason: links are not allowed here\n│ Message deleted.\n│ Warns: ${newCount}/${MAX_WARNS}\n│ ${remaining} more and you're GONE. 😈`),
            mentions: [sender]
        });
    } catch (err) {
        console.error('[ANTILINK] Error:', err.message);
    }
};
