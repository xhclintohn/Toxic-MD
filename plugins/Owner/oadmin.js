import ownerMiddleware from '../../utils/botUtil/Ownermiddleware.js'; 
import { sendInteractive } from '../../lib/sendInteractive.js';
import { senderIdentity } from '../../lib/targetResolver.js';

export default async (context) => {
    await ownerMiddleware(context, async () => {
        const { client, m, Owner, isBotAdmin } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

                 if (!m.isGroup) {
                     await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                     return sendInteractive(client, m, `╭─❏ 「 OADMIN 」
│ \n│ This command is meant for groups.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
                 }
         if (!isBotAdmin) {
             await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
             return sendInteractive(client, m, `╭─❏ 「 OADMIN 」
│ \n│ I need admin privileges.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`); 
         }

                 let participants = context.participants || context.groupMetadata?.participants || [];
                 if (!participants.length) {
                     try {
                         const meta = await client.groupMetadata(m.chat);
                         participants = meta?.participants || [];
                     } catch {}
                 }
                 const identity = senderIdentity(m, participants);
                 await client.groupParticipantsUpdate(m.chat, [identity.participantJid || identity.mentionJid || m.sender], 'promote');
 sendInteractive(client, m, `╭─❏ 「 PROMOTED」
│ Promoted. Now you have power.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`); 
          })

}
