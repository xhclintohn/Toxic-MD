import { sendInteractive } from '../../lib/sendInteractive.js';
import ownerMiddleware from '../../utils/botUtil/Ownermiddleware.js';
import { listChannelPosts, removeChannelPosts } from '../../lib/groupStatusStore.js';

const DEFAULT_CHANNEL_JID = process.env.CHANNEL_JID || '120363425667150709@newsletter';

const fmt = (msg) => `╭─❏ 「 CHANNEL DELETE 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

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
    lines.push('│ ', '│ Use .chdel <number> to delete one of these, or .chdel all to delete them all.');
    return lines.join('\n');
}

export default {
    name: 'chdel',
    aliases: ['channeldelete', 'deletechannel', 'delchpost', 'chpostdel'],
    description: 'Deletes one of your channel posts. Usage: .chdel <number>, .chdel all, or .chdel <channel id> <number>',
    run: async (context) => {
        await ownerMiddleware(context, async () => {
            const { client, m, args, prefix } = context;
            await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

            const help = fmt(
                'Delete one of your channel posts:\n' +
                `│ ${prefix}chdel <number>\n` +
                `│ ${prefix}chdel all\n` +
                `│ ${prefix}chdel <channel id> <number>\n` +
                `│ ${prefix}chdel list — shows the posts I have on record\n` +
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

            const posts = listChannelPosts(chanJid);
            if (!posts.length) return sendInteractive(client, m, fmt('No posts on record for that channel yet.\n│ I only see posts made while I am online.'));

            let toDelete = [];
            if (rest[0].toLowerCase() === 'all') {
                toDelete = [...posts];
            } else {
                const pick = rest[0];
                let entry = null;
                if (/^\d+$/.test(pick) && Number(pick) >= 1 && Number(pick) <= posts.length) {
                    entry = posts[posts.length - Number(pick)];
                } else {
                    entry = posts.find((e) => e.serverId === pick || e.id === pick);
                }
                if (!entry) return sendInteractive(client, m, fmt(`Could not find that post.\n│ Try ${prefix}chdel list to see what I have on record.`));
                toDelete = [entry];
            }

            const done = [];
            let failed = 0;
            let failedMsg = '';
            for (const entry of toDelete) {
                if (!entry.serverId) {
                    failed++;
                    failedMsg = 'I do not have the server id for that post yet. Wait a moment for the publish to confirm, then try again.';
                    continue;
                }
                try {
                    await client.sendMessage(chanJid, {
                        delete: { remoteJid: chanJid, id: entry.id, fromMe: true, server_id: entry.serverId }
                    });
                    done.push(entry.id);
                } catch (e) {
                    failed++;
                    failedMsg = String(e?.message || e);
                }
            }
            if (done.length) removeChannelPosts(chanJid, done);
            await client.sendMessage(m.chat, { react: { text: failed ? '⚠️' : '✅', key: m.reactKey } }).catch(() => {});
            if (done.length && !failed) {
                return sendInteractive(client, m, fmt(`Deleted *${done.length}* channel post${done.length === 1 ? '' : 's'}.`));
            }
            if (!done.length && /403|forbidden/i.test(failedMsg)) {
                return sendInteractive(client, m, fmt('WhatsApp refused the delete.\n│ I can only delete posts on channels this bot admins.'));
            }
            return sendInteractive(client, m, fmt(
                (done.length ? `Deleted *${done.length}* channel post${done.length === 1 ? '' : 's'}.\n│ ` : '') +
                `Failed: *${failed}* — ${failedMsg.slice(0, 120)}`
            ));
        });
    }
};
