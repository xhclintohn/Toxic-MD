import { sendInteractive } from '../../lib/sendInteractive.js';
import { participantIdentity } from '../../lib/targetResolver.js';
import { primeGroupUsernames } from '../../lib/usernameResolver.js';

export default async (context) => {
    const { client, m, groupMetadata, text } = context;
    await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

    if (!m.isGroup) return sendInteractive(client, m, `│ Command meant for groups.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);

    try {
        const participants = groupMetadata?.participants || [];
        await primeGroupUsernames(client, groupMetadata || participants, { chat: m.chat }).catch(() => {});
        const identities = participants.map(p => participantIdentity(p)).filter(identity => identity.mentionJid);
        const mentions = [...new Set(identities.map(identity => identity.mentionJid))];
        const txt = [
            `╭─❏ 「 TAG ALL 」`,
            `│ Message: ${text ? text : 'Yo, listen up!'}`,
            `│ `,
            ...identities.map(identity => `│ ${identity.label}`),
            `╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`
        ].join('\n');
        await client.sendMessage(m.chat, { text: txt, mentions });
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
    } catch (error) {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
        await sendInteractive(client, m, `│ Failed to tag participants.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
    }
};