import { setAfk, removeAfk, isAfk } from '../../features/afk.js';
import { sendInteractive } from '../../lib/sendInteractive.js';
import { senderIdentity, identityKeys } from '../../lib/targetResolver.js';

export default {
    name: 'afk',
    alias: ['away', 'brb'],
    description: 'Set yourself as AFK',
    run: async (context) => {
        const { client, m } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });
        const identity = senderIdentity(m, context.participants || context.groupMetadata?.participants || []);
        const afkKeys = [...new Set([...identityKeys(identity), identity.pn, identity.lid].filter(Boolean))];
        const reason = context.text || context.q || 'no reason';

        if (afkKeys.some(key => isAfk(key))) {
            for (const key of afkKeys) removeAfk(key);
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, `╭─❏ 「 AFK 」\n│ AFK removed. Welcome back, ghost. 👁️\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }

        for (const key of afkKeys) setAfk(key, reason);
        return client.sendMessage(m.chat, {
            text: `╭─❏ 「 AFK SET」\n│ ${identity.label} went AFK.\n│ Reason: ${reason}\n│ Don't bother them. 🚫\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
            mentions: [identity.mentionJid || m.sender]
        });
    }
};
