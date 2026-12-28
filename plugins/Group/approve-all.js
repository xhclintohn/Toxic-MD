import { sendInteractive } from '../../lib/sendInteractive.js';
import { participantIdentity } from '../../lib/targetResolver.js';
import { primeGroupUsernames } from '../../lib/usernameResolver.js';
export default async (context) => {
  const { client, m, chatUpdate, store, isBotAdmin, isAdmin } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

  if (!m.isGroup) {
    await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
    return sendInteractive(client, m, `╭─❏ 「 ERROR」
│ This command is for groups only.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
  }

  if (!isAdmin) {
    await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
    return sendInteractive(client, m, `╭─❏ 「 ERROR」
│ Only admins can do this.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
  }

  if (!isBotAdmin) {
    await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
    return sendInteractive(client, m, `╭─❏ 「 ERROR」
│ I don't have admin rights. Please make me admin.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
  }

  const responseList = await client.groupRequestParticipantsList(m.chat);
  await primeGroupUsernames(client, responseList.map(r => ({ id: r.jid, username: r.username || '' })), { chat: m.chat }).catch(() => {});

  if (responseList.length === 0) {
    await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
    return sendInteractive(client, m, `╭─❏ 「 NO REQUESTS」
│ No pending requests.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
  }

  await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });

  for (const participant of responseList) {
    try {
      const response = await client.groupRequestParticipantsUpdate(
        m.chat,
        [participant.jid],
        "approve"
      );
      console.log(response);
    } catch (error) {
    await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
      console.error('Error approving participant:', error);
      return sendInteractive(client, m, `╭─❏ 「 ERROR」
│ Couldn't approve ${participantIdentity({ id: participant.jid || '', phoneNumber: participant.phone_number || participant.phoneNumber || participant.pn || '', username: participant.username || '' }).label}. Please check your group.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`, { mentions: [participant.jid] });
    }
  }

  sendInteractive(client, m, `╭─❏ 「 APPROVED」
│ Ugh, fine, all the desperate\n│ wannabes got approved.\n│ Happy now, you pest?\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
};
