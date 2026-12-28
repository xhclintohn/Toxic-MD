import middleware from '../../utils/botUtil/middleware.js';
import { sendInteractive } from '../../lib/sendInteractive.js';
import { participantIdentity, senderIdentity } from '../../lib/targetResolver.js';
import { getSkipNums, isSkippedIdentity } from '../../lib/groupKick.js';
import { primeGroupUsernames } from '../../lib/usernameResolver.js';

export default async (context) => {
    await middleware(context, async () => {
        const { client, m, args, participants, mycode } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

        const code = String(mycode || '').replace(/\D/g, '');
        const skip = await getSkipNums(client, senderIdentity(m, participants || []));
        await primeGroupUsernames(client, participants || [], { chat: m.chat }).catch(() => {});
        const seen = new Set();
        const foreign = [];
        for (const participant of participants || []) {
            if (participant.admin) continue;
            const identity = participantIdentity(participant);
            const jid = identity.participantJid || identity.jid;
            if (!jid || seen.has(jid)) continue;
            if (!identity.pn || (code && identity.pn.startsWith(code))) continue;
            if (isSkippedIdentity(skip, identity)) continue;
            seen.add(jid);
            foreign.push({ jid, label: identity.label });
        }
        const foreignList = foreign.map(entry => entry.jid);

        if (!args || !args[0]) {
            if (foreignList.length === 0) {
                await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
                return sendInteractive(client, m, `╭─❏ 「 FOREIGNERS」\n│ No foreigners detected. Group is clean, for now.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
            }
            let txt = `╭─❏ 「 FOREIGNERS」\n│ Country code not matching: ${mycode}\n│ Found ${foreignList.length} unwanted guests:\n│ \n`;
            for (const entry of foreign) txt += `╭─❏ 「 FOREIGNERS 」\n│ ${entry.label}\n`;
            txt += `╭─❏ 「 FOREIGNERS 」\n│ \n│ Send .foreigners -x to yeet them all\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
            await client.sendMessage(m.chat, { text: txt, mentions: foreignList }, { quoted: m });
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
        } else if (args[0] === '-x') {
            await client.sendMessage(m.chat, {
                text: `╭─❏ 「 PURGE MODE」\n│ Removing all ${foreignList.length} foreigners now.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`
            }, { quoted: m });
            setTimeout(async () => {
                await client.groupParticipantsUpdate(m.chat, foreignList, 'remove');
                setTimeout(() => {
                    sendInteractive(client, m, `╭─❏ 「 FOREIGNERS 」\n│ All foreigners removed. Group cleansed.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
                }, 1000);
            }, 1000);
        }
    });
};
