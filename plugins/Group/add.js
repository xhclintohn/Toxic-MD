import middleware from '../../utils/botUtil/middleware.js';
import { getBinaryNodeChild, getBinaryNodeChildren } from '@whiskeysockets/baileys';
import { sendInteractive } from '../../lib/sendInteractive.js';
import { resolveTargetIdentity, participantIdentity, matchesIdentity } from '../../lib/targetResolver.js';

export default async (context) => {
    await middleware(context, async () => {
        const { client, m, participants, botname, groupMetadata, text, pushname } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

        const memberIdentities = (participants || []).map(user => participantIdentity(user));
        const alreadyMember = (identity) => !!identity && memberIdentities.some(member => matchesIdentity(member, identity));

        const numberList = (text || '').split(',')
            .map((v) => v.trim())
            .filter((v) => /^\+?[\d\s\-()]+$/.test(v))
            .map((v) => v.replace(/[^0-9]/g, ''))
            .filter((v) => v.length > 4 && v.length < 20 && !alreadyMember(participantIdentity(v + '@s.whatsapp.net')));

        const checkedUsers = await Promise.all(
            [...new Set(numberList)].map(async (v) => {
                const exists = await client.onWhatsApp(v + '@s.whatsapp.net');
                return { num: v, exists: exists?.[0]?.exists, lid: exists?.[0]?.lid || '' };
            })
        );

        const users = [];
        const knownLabels = new Map();
        for (const entry of checkedUsers.filter(v => v.exists)) {
            const jid = entry.num + '@s.whatsapp.net';
            users.push(jid);
            knownLabels.set(entry.num, '@' + entry.num);
            if (entry.lid) knownLabels.set(String(entry.lid).split('@')[0].split(':')[0], '@' + entry.num);
        }

        const hasTarget = !!m.quoted || (m.mentionedJid && m.mentionedJid.length > 0) || (text || '').includes('@');
        if (hasTarget) {
            const target = await resolveTargetIdentity(client, context, { participants, allowUsernameOnly: true }).catch(() => null);
            const addJid = target?.pnJid || target?.lidJid || '';
            if (addJid && !alreadyMember(target) && !users.includes(addJid)) {
                users.push(addJid);
                knownLabels.set(addJid.split('@')[0], target.label);
                if (target.pn) knownLabels.set(target.pn, target.label);
                if (target.lid) knownLabels.set(target.lid, target.label);
            }
        }

        if (!text && !hasTarget) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
            return sendInteractive(client, m, `╭─❏ 「 ERROR」\n│ Provide a number or @username to be added.\n│ Format: add 254114885159\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }

        if (!users.length) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
            return sendInteractive(client, m, `╭─❏ 「 ADD」\n│ That user was not found, or they are already in the group.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }

        const response = await client.query({
            tag: 'iq',
            attrs: {
                type: 'set',
                xmlns: 'w:g2',
                to: m.chat },
            content: users.map((jid) => ({
                tag: 'add',
                attrs: {},
                content: [{ tag: 'participant', attrs: { jid } }] })) });

        const add = getBinaryNodeChild(response, 'add');
        const participant = getBinaryNodeChildren(add, 'participant');

        let respon = await client.groupInviteCode(m.chat);

        for (const user of participant.filter((item) => item.attrs.error === 401 || item.attrs.error === 403 || item.attrs.error === 408)) {
            const jid = user.attrs.jid;
            const who = knownLabels.get(String(jid || '').split('@')[0].split(':')[0]) || participantIdentity(jid).label;
            const content = getBinaryNodeChild(user, 'add_request');
            const invite_code = content.attrs.code;
            const invite_code_exp = content.attrs.expiration;

            let teza;
            if (user.attrs.error === 401) {
                teza = `╭─❏ 「 ADD 」
│ ${who} has blocked the bot.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
            } else if (user.attrs.error === 403) {
                teza = `╭─❏ 「 ADD 」
│ ${who} has set privacy settings for group adding.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
            } else if (user.attrs.error === 408) {
                teza = `╭─❏ 「 ADD 」
│ ${who} recently left the group.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
            }

            await sendInteractive(client, m, teza);

            let links = `╭─❏ 「 GROUP INVITE」
│ ${pushname} is trying to add you to\n│ ${groupMetadata.subject}\n│ \n│ https://chat.whatsapp.com/${respon}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

            await client.sendMessage(jid, { text: links });
        }

        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
    });
};
