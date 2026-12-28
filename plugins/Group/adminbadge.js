import middleware from '../../utils/botUtil/middleware.js';
import { sendInteractive } from '../../lib/sendInteractive.js';

export default {
    name: 'adminbadge',
    aliases: ['admb'],
    description: 'Show the admin badge on the bot in this group.',
    run: async (context) => {
        await middleware(context, async () => {
            const { client, m } = context;
            await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
            let proto;
            try {
                ({ proto } = await import('@whiskeysockets/baileys'));
            } catch (e) {
                
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, `╭─❏ 「 ADMIN BADGE」
│ Failed. Try again.
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
            }
            const original = proto.MemberLabel.encode;
            proto.MemberLabel.encode = function (message, writer) {
                const w = original.call(this, message, writer);
                if (message?.showAdminBadge) w.uint32(24).bool(true);
                return w;
            };
            try {
                await client.relayMessage(m.chat, {
                    protocolMessage: {
                        type: proto.Message.ProtocolMessage.Type.GROUP_MEMBER_LABEL_CHANGE ?? 30,
                        memberLabel: {
                            label: '',
                            labelTimestamp: Math.floor(Date.now() / 1000),
                            showAdminBadge: true
                        }
                    }
                }, {
                    additionalNodes: [{
                        tag: 'meta',
                        attrs: {
                            tag_reason: 'user_update',
                            appdata: 'member_tag'
                        },
                        content: undefined
                    }]
                });
                
                await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, `╭─❏ 「 ADMIN BADGE」
│ Admin badge set ✅
│ Check on phone, Web won't show it.
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
            } catch (e) {
                
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, `╭─❏ 「 ADMIN BADGE」
│ Failed. Make sure I'm admin here.
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
            } finally {
                proto.MemberLabel.encode = original;
            }
        });
    }
};
