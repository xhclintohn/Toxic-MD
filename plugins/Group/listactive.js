import { sendInteractive } from '../../lib/sendInteractive.js';
import { participantIdentity } from '../../lib/targetResolver.js';
import { primeGroupUsernames } from '../../lib/usernameResolver.js';

export default {
    name: 'listactive',
    aliases: ['activelist', 'aet', 'activeusers', 'topactive', 'active'],
    description: 'Show top 10 most active users in this group by message count (tags only)',
    run: async (context) => {
        const { client, m, isGroup } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });
        const _isGroup = isGroup || m.isGroup || m.chat?.endsWith('@g.us');
        if (!_isGroup) {
            return sendInteractive(client, m, `╭─❏ 「 Aᴄᴛɪᴠᴇ Lɪsᴛ」\n│\n│ Groups only.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }
        try {
            const meta = await client.groupMetadata(m.chat);
            const participants = meta.participants || [];
            const allCountsByGroup = global._toxicMsgCountsByGroup || {};
            const allCounts = global._toxicMsgCounts || {};
            const pushNames = globalThis._toxicPushNames || new Map();

            await primeGroupUsernames(client, meta, { chat: m.chat }).catch(() => {});
            const users = participants
                .filter(p => {
                    const jid = p.id || p.jid || '';
                    return jid && !jid.endsWith('@newsletter') && !jid.endsWith('@g.us');
                })
                .map(p => {
                    const identity = participantIdentity(p);
                    const keys = new Set([identity.pn, identity.lid, (p.id || p.jid || '').split('@')[0].split(':')[0]].filter(Boolean));
                    if (identity.lid && globalThis.lidPhoneCache?.get(identity.lid)) {
                        keys.add(String(globalThis.lidPhoneCache.get(identity.lid)).replace(/\D/g, ''));
                    }
                    let count = 0;
                    for (const key of keys) {
                        const found = allCountsByGroup[m.chat + ':' + key] || allCounts[key] || 0;
                        if (found > count) count = found;
                    }
                    return { jid: identity.mentionJid, label: identity.label, count };
                })
                .filter(u => u.count > 0 && u.jid)
                .sort((a, b) => b.count - a.count)
                .slice(0, 10);

            if (!users.length) {
                await client.sendMessage(m.chat, { react: { text: '📋', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, `╭─❏ 「 Aᴄᴛɪᴠᴇ Lɪsᴛ」\n│\n│ No activity data yet.\n│ Keep chatting and try again.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
            }

            let text = `╭─❏ 「 Aᴄᴛɪᴠᴇ Lɪsᴛ」\n│\n│ Top ${users.length} active users:\n│\n`;
            const mentions = [];
            users.forEach((u, i) => {
                text += `│ ${i + 1}. ${u.label} — ${u.count.toLocaleString()} msgs\n`;
                mentions.push(u.jid);
            });
            text += `│\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
            await client.sendMessage(m.chat, { text, mentions });
        } catch (e) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, `╭─❏ 「 Eʀʀᴏʀ」\n│\n│ Failed to load active list.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }
    }
};
