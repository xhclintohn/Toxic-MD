import middleware from '../../utils/botUtil/middleware.js';
import { participantIdentity, senderIdentity } from '../../lib/targetResolver.js';
import { getSkipNums, isSkippedIdentity } from '../../lib/groupKick.js';

const BOX = (title, lines) => {
    const body = (Array.isArray(lines) ? lines : [lines]).map(l => `│ ${l}`).join('\n');
    return `╭─❏ 「 ${title}」
│
${body}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
};

export default {
    name: 'promoteall',
    aliases: ['pall'],
    description: 'Promotes all non-admin members to admin',
    run: async (context) => {
        await middleware(context, async () => {
            const { client, m, isBotAdmin } = context;
            await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

            if (!m.isGroup) return client.sendMessage(m.chat, { text: BOX('ERROR', ['Group only command.']) });
            if (!isBotAdmin) return client.sendMessage(m.chat, { text: BOX('ERROR', ['Make me admin first.']) });

            try {
                const meta = await client.groupMetadata(m.chat);
                const participants = meta.participants;
                const skip = await getSkipNums(client, null);
                const seen = new Set();
                const jids = [];
                for (const participant of participants) {
                    if (participant.admin === 'admin' || participant.admin === 'superadmin') continue;
                    const identity = participantIdentity(participant);
                    const jid = identity.participantJid || identity.jid;
                    if (!jid || seen.has(jid)) continue;
                    if (isSkippedIdentity(skip, identity)) continue;
                    seen.add(jid);
                    jids.push(jid);
                }

                if (!jids.length) return client.sendMessage(m.chat, { text: BOX('PROMOTEALL', ["Everyone's already an admin. Nothing to do."]) });

                await client.sendMessage(m.chat, { text: BOX('PROMOTEALL', [`Promoting ${jids.length} members...`]) });

                const batchSize = 5;
                let promoted = 0;
                for (let i = 0; i < jids.length; i += batchSize) {
                    const batch = jids.slice(i, i + batchSize);
                    try { await client.groupParticipantsUpdate(m.chat, batch, 'promote'); promoted += batch.length; } catch {}
                    if (i + batchSize < jids.length) await new Promise(r => setTimeout(r, 1500));
                }

                await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
                await client.sendMessage(m.chat, {
                    text: BOX('PROMOTEALL', [`Done. ${promoted} member(s) promoted to admin.`, `You made everyone a boss. Congrats on the chaos.`])
                });
            } catch (err) {
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
                await client.sendMessage(m.chat, { text: BOX('ERROR', [`Failed: ${err.message?.slice(0, 60)}`]) });
            }
        });
    }
};
