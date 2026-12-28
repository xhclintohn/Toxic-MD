import { primeGroupUsernames } from '../../lib/usernameResolver.js';
import { participantIdentity, senderIdentity } from '../../lib/targetResolver.js';
import { getSkipNums, isSkippedIdentity } from '../../lib/groupKick.js';

const BATCH_SIZE = 30;
const BATCH_DELAY = 600;

const BOX = (title, lines) => {
    const body = (Array.isArray(lines) ? lines : [lines]).map(l => `│ ${l}`).join('\n');
    return `╭─❏ 「 ${title} 」\n│\n${body}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
};

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export default {
    name: 'kickall',
    aliases: ['kam', 'kgc'],
    description: 'Removes every member from a group',
    run: async (context) => {
        const { client, m, args, Owner, isBotAdmin, isAdmin } = context;

        const remoteArg = (args || []).find(a => typeof a === 'string' && a.endsWith('@g.us'));
        const isRemote = !!remoteArg;
        const targetChat = isRemote ? remoteArg : m.chat;

        if (isRemote && !Owner) {
            return client.sendMessage(m.chat, { text: BOX('KGC', ['Remote purge is owner only.']) }, { quoted: m });
        }

        if (!isRemote) {
            if (!m.isGroup) {
                return client.sendMessage(m.chat, { text: BOX('KGC', ['This command works in groups only.']) }, { quoted: m });
            }
            if (!Owner && !isAdmin) {
                return client.sendMessage(m.chat, { text: BOX('KGC', ['Admins only.']) }, { quoted: m });
            }
            if (!isBotAdmin) {
                return client.sendMessage(m.chat, { text: BOX('KGC', ['Make me admin first.']) }, { quoted: m });
            }
        }

        let metadata;
        try {
            metadata = await client.groupMetadata(targetChat);
        } catch {
            return client.sendMessage(m.chat, { text: BOX('KGC', ['Could not read that group.']) }, { quoted: m });
        }

        const participants = metadata?.participants || [];
        primeGroupUsernames(client, metadata, { chat: targetChat }).catch(() => {});

        const skip = await getSkipNums(client, senderIdentity(m, participants));
        const targets = [];
        const seen = new Set();
        for (const p of participants) {
            const identity = participantIdentity(p);
            const jid = identity.participantJid || identity.jid;
            if (!jid || seen.has(jid)) continue;
            if (isSkippedIdentity(skip, identity)) continue;
            seen.add(jid);
            targets.push(jid);
        }

        if (!targets.length) {
            if (isRemote) return client.sendMessage(m.chat, { text: BOX('KGC', ['Nothing left to remove there.']) }, { quoted: m });
            return;
        }

        let removed = 0;
        let failed = 0;
        for (let i = 0; i < targets.length; i += BATCH_SIZE) {
            const batch = targets.slice(i, i + BATCH_SIZE);
            try {
                const res = await client.groupParticipantsUpdate(targetChat, batch, 'remove');
                if (Array.isArray(res)) {
                    for (const entry of res) {
                        const status = String(entry?.status ?? entry?.code ?? '200');
                        if (status === '200') removed++;
                        else failed++;
                    }
                } else {
                    removed += batch.length;
                }
            } catch {
                failed += batch.length;
            }
            if (i + BATCH_SIZE < targets.length) await sleep(BATCH_DELAY);
        }

        if (isRemote) {
            await client.sendMessage(m.chat, {
                text: BOX('KGC', [
                    `Group: ${metadata.subject || targetChat}`,
                    `Removed: ${removed}`,
                    `Failed: ${failed}`
                ])
            }, { quoted: m });
        }
    }
};
