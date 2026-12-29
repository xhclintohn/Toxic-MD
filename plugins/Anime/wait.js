import { sendInteractive } from '../../lib/sendInteractive.js';
import { uploadTempUrl } from '../../lib/toUrl.js';
import { traceMoeSearch } from '../../lib/elainaFallbacks.js';

function clock(seconds) {
    const total = Math.max(Math.round(seconds), 0);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
}

export default {
    name: 'wait',
    aliases: ['whatanime', 'animewait', 'trace'],
    description: 'Find which anime a screenshot is from. Reply to an image.',
    run: async (context) => {
        const { client, m, prefix } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
        const fmt = (msg) => `╭─❏ 「 WHAT ANIME」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
        const quoted = m.message?.imageMessage ? m : m.quoted;
        if (!quoted || typeof quoted.download !== 'function') {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Reply to an anime screenshot with ${prefix}wait and I will find the scene.`));
        }
        try {
            const buffer = await quoted.download();
            if (!buffer?.length) throw new Error('Could not download that image');
            const imageUrl = await uploadTempUrl(buffer, 'jpg');
            const hit = await traceMoeSearch(imageUrl);
            const percent = Math.round(hit.similarity * 100);
            if (hit.similarity < 0.85) {
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, fmt(`Not confident enough (${percent}% match). Closest was:\n│ ${hit.filename}\n│ Try a cleaner screenshot without borders or text.`));
            }
            const lines = [
                hit.filename,
                hit.episode !== null ? `Episode: ${hit.episode}` : null,
                `Scene time: ${clock(hit.at)}`,
                `Match: ${percent}%`,
                hit.anilistId ? `AniList: https://anilist.co/anime/${hit.anilistId}` : null,
                hit.quotaLeft !== null ? `Searches left today: ${hit.quotaLeft}` : null
            ].filter(Boolean).join('\n│ ');
            if (hit.video) {
                await client.sendMessage(m.chat, { video: { url: hit.video }, caption: fmt(lines) }).catch(async () => {
                    await sendInteractive(client, m, fmt(lines));
                });
            } else {
                await sendInteractive(client, m, fmt(lines));
            }
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        } catch (e) {
            console.error('wait error:', e.message);
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Failed: ${e.message}`));
        }
    }
};
