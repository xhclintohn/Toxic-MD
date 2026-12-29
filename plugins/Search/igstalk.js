import { sendInteractive } from '../../lib/sendInteractive.js';
import { igStalk } from '../../lib/elainaFallbacks.js';

export default {
    name: 'igstalk',
    aliases: ['igprofile', 'instastalk'],
    description: 'Look up an Instagram profile',
    run: async (context) => {
        const { client, m, text, prefix } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
        const fmt = (msg) => `╭─❏ 「 IG PROFILE」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
        if (!text) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Example: ${prefix}igstalk username`));
        }
        try {
            const profile = await igStalk(text);
            const lines = [
                profile.title,
                `@${profile.username}`,
                profile.followers ? `Followers: ${profile.followers}` : null,
                profile.following ? `Following: ${profile.following}` : null,
                profile.posts ? `Posts: ${profile.posts}` : null,
                profile.description ? `Bio: ${profile.description}` : null,
                `Profile: ${profile.profileUrl}`
            ].filter(Boolean).join('\n│ ');
            if (profile.image) {
                await client.sendMessage(m.chat, { image: { url: profile.image }, caption: fmt(lines) }).catch(async () => {
                    await sendInteractive(client, m, fmt(lines));
                });
            } else {
                await sendInteractive(client, m, fmt(lines));
            }
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        } catch (e) {
            console.error('igstalk error:', e.message);
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Failed: ${e.message}`));
        }
    }
};
