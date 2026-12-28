import { sendInteractive } from '../../lib/sendInteractive.js';
import { resolveTargetIdentity } from '../../lib/targetResolver.js';

  export default {
      name: 'profile',
      aliases: ['getpp', 'pp', 'pfp'],
      description: 'Get profile picture. In a group with no args, sends the group pic and description.',
      run: async (context) => {
          const { client, m, text, pict } = context;
          await client.sendMessage(m.chat, { react: { text: '⏳', key: m.reactKey } });

          try {
              if (m.isGroup && !text && !m.quoted) {
                  const meta = await client.groupMetadata(m.chat);
                  let ppUrl = pict;
                  try {
                      ppUrl = await client.profilePictureUrl(m.chat, 'image');
                  } catch {}
                  const desc = (meta.desc && meta.desc.toString().trim()) || 'No description set.';
                  await client.sendMessage(m.chat, {
                      image: { url: ppUrl },
                      caption: `╭─❏ 「 GROUP PIC 」\n│ \n│ *${meta.subject}*\n│ \n│ ${desc}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`
                  });
                  await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
                  return;
              }

              let participants = [];
              if (m.isGroup) {
                  try {
                      const meta = await client.groupMetadata(m.chat);
                      participants = meta?.participants || [];
                  } catch {}
              }
              const targetIdentity = await resolveTargetIdentity(client, context, { participants, allowSelfFallback: true, allowUsernameOnly: true }).catch(() => null);
              const targetUser = targetIdentity?.mentionJid || targetIdentity?.jid || m.sender;
              let displayName;
              try {
                  const profileName = await client.getName(targetIdentity?.pnJid || targetUser);
                  displayName = targetIdentity?.username ? '@' + targetIdentity.username : (profileName || targetIdentity?.label || targetUser.split('@')[0]);
              } catch {
                  displayName = targetIdentity?.label || targetUser.split('@')[0];
              }

              let ppUrl = pict;
              for (const candidate of [...new Set([targetIdentity?.pnJid, targetIdentity?.lidJid, targetUser].filter(Boolean))]) {
                  try {
                      ppUrl = await client.profilePictureUrl(candidate, 'image');
                      if (ppUrl) break;
                  } catch {}
              }

              await client.sendMessage(m.chat, {
                  image: { url: ppUrl },
                  caption: `╭─❏ 「 PROFILE 」\n│ \n│ ${displayName}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                  mentions: targetUser !== m.sender ? [targetUser] : []
              });
              await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });

          } catch (error) {
              await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
              console.error('Profile error:', error);
              await sendInteractive(client, m, `╭─❏ 「 ERROR 」\n│ \n│ Failed to fetch profile.\n│ The user probably blocked you or\n│ their privacy settings are stricter\n│ than your intelligence.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
          }
      }
  };
  