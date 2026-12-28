import middleware from '../../utils/botUtil/middleware.js';
import { resolveTargetJid } from '../../lib/lidResolver.js';
import { sendInteractive } from '../../lib/sendInteractive.js';
import { primeGroupUsernames } from '../../lib/usernameResolver.js';
import { resolveTargetIdentity, participantIdentity, findParticipantIdentity, identityMatchesList } from '../../lib/targetResolver.js';

const DEV_NUMBER = '254114885159';

export default {
    name: 'demote',
    aliases: ['unadmin', 'removeadmin', 'deadmin', 'demoteuser'],
    description: 'Demotes a user from admin in a group',
    run: async (context) => {
        await middleware(context, async () => {
            const { client, m, prefix } = context;
            await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

            const groupMetadata = await client.groupMetadata(m.chat);
            const participants = groupMetadata.participants;
            primeGroupUsernames(client, groupMetadata, { chat: m.chat }).catch(() => {});

            let targetIdentity = await resolveTargetIdentity(client, context, { participants }).catch(() => null);
            let rawJid = targetIdentity?.participantJid || targetIdentity?.jid || null;
            if (!rawJid && m.quoted?.sender) {
                rawJid = m.quoted.sender;
            } else if (!rawJid && m.mentionedJid && m.mentionedJid.length > 0) {
                rawJid = m.mentionedJid[0];
            }
            if (!targetIdentity && rawJid) targetIdentity = findParticipantIdentity(participants, participantIdentity(rawJid)) || participantIdentity(rawJid);
            const picked = targetIdentity ? { jid: targetIdentity.participantJid || targetIdentity.jid, label: targetIdentity.label } : null;

            if (!rawJid) {
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, `╭─❏ 「 DEMOTE 」
│ Mention or quote a user. ${prefix}demote @user\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
            }

            const target = picked?.jid || resolveTargetJid(rawJid, participants) || rawJid;
            if (!target) {
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, `╭─❏ 「 DEMOTE 」
│ Couldn't find that person in this group.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
            }

            const _botNum = (client.user.id.split(':')[0].split('@')[0].replace(/\D/g, ''));
            const _botLid = (client.user?.lid || '').split(':')[0].split('@')[0].replace(/\D/g, '');
            const _protected = [DEV_NUMBER, _botNum, _botLid ? 'lid:' + _botLid : '', client.user?.username ? '@' + client.user.username : ''].filter(Boolean);
            if (identityMatchesList(_protected, targetIdentity)) {
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, `╭─❏ 「 DEMOTE 」
│ That command cannot be used on the dev or the bot.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
            }

            try {
                await client.groupParticipantsUpdate(m.chat, [target], 'demote');
                await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
                await client.sendMessage(m.chat, {
                    text: `╭─❏ 「 DEMOTED」
│ ${picked?.label || '@' + target.split('@')[0]} got stripped of admin.\n│ Back to being a nobody.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                    mentions: [target]
                });
            } catch (error) {
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                await sendInteractive(client, m, `╭─❏ 「 DEMOTE 」
│ Demote failed: ${error.message?.slice(0, 60)}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
            }
        });
    } };
