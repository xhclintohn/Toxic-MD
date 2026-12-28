import { sendInteractive } from '../../lib/sendInteractive.js';
import { participantIdentity } from '../../lib/targetResolver.js';
import { primeGroupUsernames } from '../../lib/usernameResolver.js';

export default {
    name: 'listonline',
    aliases: ['onlinelist', 'whosonline', 'onlinerusers', 'usersonline'],
    description: 'List group members who are currently online',
    run: async (context) => {
        const { client, m, isGroup } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });
        const _isGroup = isGroup || m.isGroup || m.chat?.endsWith('@g.us');
        if (!_isGroup) {
            return sendInteractive(client, m, `╭─❏ 「 Oɴʟɪɴᴇ Lɪsᴛ」\n│\n│ This only works in groups.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }
        try {
            const meta = await client.groupMetadata(m.chat);
            const participants = (meta.participants || []).slice(0, 25);

            await primeGroupUsernames(client, participants, { chat: m.chat }).catch(() => {});
            const memberMap = [];
            for (const p of participants) {
                const identity = participantIdentity(p);
                const originalJid = identity.participantJid || p.id || p.jid || '';
                if (!originalJid) continue;
                let phone = identity.pn || '';
                if (!phone && identity.lid) {
                    const cached = globalThis.lidPhoneCache?.get(identity.lid);
                    if (cached) phone = String(cached).replace(/\D/g, '');
                    else if (globalThis.resolvePhoneFromLid) {
                        const resolved = globalThis.resolvePhoneFromLid(identity.lidJid);
                        if (resolved && !resolved.endsWith('@lid')) phone = resolved.split('@')[0].replace(/\D/g, '');
                    }
                }
                memberMap.push({
                    originalJid,
                    phoneJid: phone ? phone + '@s.whatsapp.net' : '',
                    lidJid: identity.lidJid || '',
                    phone,
                    lidNum: identity.lid || '',
                    label: identity.label
                });
            }

            for (const { originalJid, phoneJid, lidJid } of memberMap) {
                try { await client.presenceSubscribe(originalJid); } catch {}
                if (phoneJid && phoneJid !== originalJid) {
                    try { await client.presenceSubscribe(phoneJid); } catch {}
                }
                if (lidJid && lidJid !== originalJid) {
                    try { await client.presenceSubscribe(lidJid); } catch {}
                }
            }

            await new Promise(r => setTimeout(r, 7000));

            const presenceMap = global._toxicPresenceMap || new Map();
            const onlineList = [];

            for (const { originalJid, phoneJid, lidJid, phone, lidNum, label } of memberMap) {
                const data =
                    presenceMap.get(originalJid) ||
                    presenceMap.get(phoneJid) ||
                    presenceMap.get(lidJid) ||
                    (phone ? presenceMap.get(phone) : null) ||
                    (lidNum ? presenceMap.get(lidNum) : null);

                if (
                    data &&
                    (data.lastKnownPresence === 'available' || data.lastKnownPresence === 'composing' || data.lastKnownPresence === 'recording') &&
                    (Date.now() - (data.timestamp || 0)) < 120000
                ) {
                    onlineList.push({ jid: originalJid, label });
                }
            }

            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
            const body = onlineList.length > 0
                ? onlineList.map((entry, i) => `│ [${i + 1}] ${entry.label}`).join('\n')
                : '│ Nobody seems online right now.\n│ WhatsApp only reports presence for subscribed contacts.';
            return client.sendMessage(m.chat, {
                text: `╭─❏ 「 Oɴʟɪɴᴇ Mᴇᴍʙᴇʀs」\n│\n${body}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                mentions: onlineList.map(entry => entry.jid)
            });
        } catch {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
            return sendInteractive(client, m, `╭─❏ 「 Oɴʟɪɴᴇ Lɪsᴛ」\n│\n│ Couldn't fetch online members.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }
    }
};
