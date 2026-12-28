import middleware from '../../utils/botUtil/middleware.js';
import { sendInteractive } from '../../lib/sendInteractive.js';
import { participantIdentity } from '../../lib/targetResolver.js';
import { primeGroupUsernames } from '../../lib/usernameResolver.js';

export default async (context) => {
    await middleware(context, async () => {
        const { client, m } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

        const response = await client.groupRequestParticipantsList(m.chat);

        if (response.length === 0) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return m.reply(`╭─❏ 「 REQUESTS」\n│ There are no pending join requests.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }

        await primeGroupUsernames(client, response.map(r => ({ id: r.jid, username: r.username || '' })), { chat: m.chat }).catch(() => {});
        const identities = response.map(r => participantIdentity({ id: r.jid || '', phoneNumber: r.phone_number || r.phoneNumber || r.pn || '', username: r.username || r.userName || '' }));
        const jids = identities.map(identity => identity.username ? '@' + identity.username : (identity.pn ? '+' + identity.pn : identity.label)).join('\n│ ');
        const mentions = identities.map(identity => identity.mentionJid).filter(Boolean);

        sendInteractive(client, m, `╭─❏ 「 PENDING REQUESTS」\n│ ${jids}\n│ \n│ Use .approve-all or .reject-all\n│ for everyone, .approve <code>\n│ e.g. .approve 254 for one country,\n│ or .approverandom <amount>\n│ e.g. .approverandom 300 random ones.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`, { mentions });
    });
};
