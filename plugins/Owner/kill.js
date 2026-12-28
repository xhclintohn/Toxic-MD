import middleware from '../../utils/botUtil/middleware.js';
import { sendInteractive } from '../../lib/sendInteractive.js';
import { participantIdentity, senderIdentity } from '../../lib/targetResolver.js';
import { getSkipNums, isSkippedIdentity } from '../../lib/groupKick.js';

export default async (context) => {
    await middleware(context, async () => {
        const { client, m, isBotAdmin } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

        if (!m.isGroup) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, `╭─❏ 「 KILL 」
│ \n│ This command is meant for groups.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }
        if (!isBotAdmin) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, `╭─❏ 「 KILL 」
│ \n│ I need admin privileges.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }

        const groupMetadata = await client.groupMetadata(m.chat);
        const participants = groupMetadata.participants;
        const skip = await getSkipNums(client, senderIdentity(m, participants));
        const seen = new Set();
        const usersToKick = [];
        for (const participant of participants) {
            const identity = participantIdentity(participant);
            const jid = identity.participantJid || identity.jid;
            if (!jid || seen.has(jid)) continue;
            if (isSkippedIdentity(skip, identity)) continue;
            seen.add(jid);
            usersToKick.push(jid);
        }

        await client.sendMessage(m.chat, { react: { text: '⚠️', key: m.reactKey } });
        await sendInteractive(client, m, `╭─❏ 「 TERMINATION」
│ GROUP TERMINATION INITIATED\n│ Removing ${usersToKick.length} participants.\n│ The group will be renamed.\n│ THIS PROCESS CANNOT BE STOPPED.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);

        try { await client.groupUpdateSubject(m.chat, "Proven Useless🦄🚮"); } catch (e) {}
        try { await client.groupUpdateDescription(m.chat, "Terminated by Tσxιƈ-ɱԃȥ\n\nA collection of digital disappointments. Your contributions were as valuable as your existence—negligible."); } catch (e) {}
        try { await client.groupRevokeInvite(m.chat); } catch (e) {}
        try { await client.groupSettingUpdate(m.chat, 'announcement'); } catch (e) {}

        for (const jid of usersToKick) {
            try {
                await client.groupParticipantsUpdate(m.chat, [jid], 'remove');
                await new Promise(res => setTimeout(res, 500));
            } catch (e) {}
        }

        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
        await sendInteractive(client, m, `╭─❏ 「 COMPLETE」
│ TERMINATION COMPLETE\n│ All participants removed.\n│ Group secured.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
    });
};
