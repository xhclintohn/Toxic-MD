import middleware from '../../utils/botUtil/middleware.js';
import { resolveTargetJid } from '../../lib/lidResolver.js';
import { sendInteractive } from '../../lib/sendInteractive.js';
import { primeGroupUsernames } from '../../lib/usernameResolver.js';
import { resolveTargetIdentity, senderIdentity, participantIdentity, findParticipantIdentity, identityMatchesList } from '../../lib/targetResolver.js';
import { matchByCountryCode, parseCountryCodeArg } from '../../lib/countryCode.js';
import { getSkipNums, isSkippedIdentity, bulkRemove } from '../../lib/groupKick.js';

const DEV_NUMBER = '254114885159';

const BOX = (title, lines) => {
  const body = (Array.isArray(lines) ? lines : [lines]).map(l => `│ ${l}`).join('\n');
  return `╭─❏ 「 ${title} 」\n${body}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
};

export default {
  name: 'remove',
  aliases: ['kick', 'yeet', 'boot', 'removemember', 'rm'],
  description: 'Removes a user from a group',
  run: async (context) => {
    await middleware(context, async () => {
      const { client, m, args, prefix } = context;
      await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

      const groupMeta = await client.groupMetadata(m.chat);
      const groupParticipants = groupMeta.participants;

      const codeArg = parseCountryCodeArg(args || []);
      if (codeArg) {
        const matched = matchByCountryCode(groupParticipants, codeArg, resolveTargetJid);
        if (!matched.length) {
          await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
          return sendInteractive(client, m, BOX('REMOVE', [`No members with country code +${codeArg} in this group.`]));
        }
        const skip = await getSkipNums(client, senderIdentity(m, groupParticipants));
        const targets = [];
        let skipped = 0;
        for (const item of matched) {
          const identity = item.identity || participantIdentity(groupParticipants.find(q => (q.id || q.jid || q.participant || '') === item.jid) || item.jid);
          if (isSkippedIdentity(skip, identity)) { skipped++; continue; }
          targets.push(identity.participantJid || item.jid);
        }
        if (!targets.length) {
          await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
          return sendInteractive(client, m, BOX('REMOVE', [`${matched.length} matched +${codeArg}, but all are protected (devs, sudos, you, bot).`, `Removed nobody.`]));
        }
        if (targets.length > 50) {
          await client.sendMessage(m.chat, { text: BOX('REMOVE', [`Purging ${targets.length} members with +${codeArg} in batches of 50...`]) });
        }
        const { removed, failed } = await bulkRemove(client, m.chat, targets);
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        return client.sendMessage(m.chat, { text: BOX('REMOVE', [`Country code +${codeArg}: ${matched.length} matched`, `Removed: ${removed}  •  Failed: ${failed}  •  Skipped: ${skipped} (devs, sudos, you, bot)`]) });
      }

      primeGroupUsernames(client, groupMeta, { chat: m.chat }).catch(() => {});

      let targetIdentity = await resolveTargetIdentity(client, context, { participants: groupParticipants }).catch(() => null);
      let rawJid = targetIdentity?.participantJid || targetIdentity?.jid || null;
      if (!rawJid && m.mentionedJid && m.mentionedJid.length > 0) rawJid = m.mentionedJid[0];
      if (!rawJid && m.quoted?.sender) rawJid = m.quoted.sender;
      if (!targetIdentity && rawJid) targetIdentity = findParticipantIdentity(groupParticipants, participantIdentity(rawJid)) || participantIdentity(rawJid);
      const picked = targetIdentity ? { jid: targetIdentity.participantJid || targetIdentity.jid, label: targetIdentity.label } : null;

      if (!rawJid) {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
        return sendInteractive(client, m, `╭─❏ 「 REMOVE 」
│ Mention or quote a user. ${prefix}kick @user\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
      }

      const participants = groupParticipants;
      const targetJid = picked?.jid || resolveTargetJid(rawJid, participants) || rawJid;
      const botJid = (client.user.id.split(':')[0].split('@')[0].replace(/\D/g, '')) + '@s.whatsapp.net';

      if (!targetJid) {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
        return sendInteractive(client, m, `╭─❏ 「 REMOVE 」
│ Couldn't find that person in this group.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
      }

      const _botNum = botJid.split('@')[0].replace(/\D/g, '');
      const _botLid = (client.user?.lid || '').split(':')[0].split('@')[0].replace(/\D/g, '');
      const _protected = [DEV_NUMBER, _botNum, _botLid ? 'lid:' + _botLid : '', client.user?.username ? '@' + client.user.username : ''].filter(Boolean);
      if (identityMatchesList(_protected, targetIdentity)) {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
        return sendInteractive(client, m, `╭─❏ 「 REMOVE 」
│ That command cannot be used on the dev or the bot.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
      }

      try {
        await client.groupParticipantsUpdate(m.chat, [targetJid], 'remove');
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
        await client.sendMessage(m.chat, {
          text: `╭─❏ 「 KICKED」
│ ${picked?.label || '@' + targetJid.split('@')[0]} got yeeted out.\n│ Good riddance, trash.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
          mentions: [targetJid]
        });
      } catch (error) {
        await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
        await sendInteractive(client, m, `╭─❏ 「 REMOVE 」
│ Couldn't kick that user.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
      }
    });
  }
};
