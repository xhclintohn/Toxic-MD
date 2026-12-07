import { sendInteractive } from '../../lib/sendInteractive.js';
import ownerMiddleware from '../../utils/botUtil/Ownermiddleware.js';
import { listChannelPosts, removeChannelPosts, updateChannelPost } from '../../lib/groupStatusStore.js';

const DEFAULT_CHANNEL_JID = process.env.CHANNEL_JID || '120363425667150709@newsletter';

const fmt = (msg) => `╭─❏ 「 CHANNEL EDIT 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

const isChannelArg = (v) => /^\d+@newsletter$/.test(v || '') || /^\d{15,20}$/.test(v || '');
const toChannelJid = (v) => v.endsWith('@newsletter') ? v : v + '@newsletter';

function _time(ts) {
    try {
        return new Date(ts).toLocaleString('en-KE', { timeZone: 'Africa/Nairobi', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
}

function _listBody(posts) {
    const lines = [`Channel posts on record (${posts.length}):`, '│ '];
    [...posts].reverse().slice(0, 10).forEach((e, i) => {
        const preview = (e.text || '').replace(/\s+/g, ' ').slice(0, 40);
        lines.push(`│ ${i + 1}. ${e.type || 'post'} — ${_time(e.ts)}${e.serverId ? '' : ' (no server id yet)'}`);
        if (preview) lines.push(`│    ${preview}`);
    });
    lines.push('│ ', '│ Use .chedit <number> <new text> to edit one of these.');
    return lines.join('\n');
}

export default {
    name: 'chedit',
    aliases: ['channeledit', 'editchannel', 'editpost', 'chpostedit'],
    description: 'Edits one of your channel posts. Usage: .chedit <number> <new text> or .chedit <channel id> <number> <new text>',
    run: async (context) => {
        await ownerMiddleware(context, async () => {
            const { client, m, args, prefix } = context;
            await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

            const help = fmt(
                'Edit one of your channel posts:\n' +
                `│ ${prefix}chedit <number> <new text>\n` +
                `│ ${prefix}chedit <channel id> <number> <new text>\n` +
                `│ ${prefix}chedit list — shows the posts I have on record\n` +
                `│ (only works on channels you admin)`
            );

            let chanJid = DEFAULT_CHANNEL_JID;
            let rest = [...(args || [])];
            if (rest[0] && isChannelArg(rest[0])) {
                chanJid = toChannelJid(rest[0]);
                rest = rest.slice(1);
            }

            if (!rest.length) return sendInteractive(client, m, help);
            if (rest[0].toLowerCase() === 'list') {
                const posts = listChannelPosts(chanJid);
                if (!posts.length) return sendInteractive(client, m, fmt('No posts on record for that channel yet.\n│ I only see posts made while I am online.'));
                return sendInteractive(client, m, fmt(_listBody(posts)));
            }

            const pick = rest[0];
            const newText = rest.slice(1).join(' ').trim();
            if (!newText) return sendInteractive(client, m, help);

            const posts = listChannelPosts(chanJid);
            if (!posts.length) return sendInteractive(client, m, fmt('No posts on record for that channel yet.\n│ I only see posts made while I am online.'));
            let entry = null;
            if (/^\d+$/.test(pick) && Number(pick) >= 1 && Number(pick) <= posts.length) {
                entry = posts[posts.length - Number(pick)];
            } else {
                entry = posts.find((e) => e.serverId === pick || e.id === pick);
            }
            if (!entry) return sendInteractive(client, m, fmt(`Could not find that post.\n│ Try ${prefix}chedit list to see what I have on record.`));
            if (entry.type && entry.type !== 'text') {
                return sendInteractive(client, m, fmt('I can only edit text posts for now.\n│ Media posts cannot be edited, only deleted.'));
            }

            try {
                const key = { remoteJid: chanJid, id: entry.id, fromMe: true };
                if (entry.serverId) key.server_id = entry.serverId;
                await client.sendMessage(chanJid, { text: newText, edit: key });
                updateChannelPost(chanJid, entry.id, { text: newText, type: 'text' });
                await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
                return sendInteractive(client, m, fmt('Channel post edited.'));
            } catch (e) {
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                const msg = String(e?.message || e);
                if (/403|forbidden/i.test(msg)) {
                    return sendInteractive(client, m, fmt('WhatsApp refused the edit.\n│ I can only edit posts on channels this bot admins.'));
                }
                return sendInteractive(client, m, fmt(`Edit failed: ${msg.slice(0, 100)}`));
            }
        });
    }
};
