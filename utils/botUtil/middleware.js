import { senderIdentity, participantIdentity, isAdminIdentity } from '../../lib/targetResolver.js';

const DEV_NUMBER = '254114885159';
const DEV_USERNAME = 'xhclinton';

const middleware = async (context, next) => {
    const { m, isBotAdmin, client } = context;
    const identity = context.senderIdentity || m.senderIdentity || senderIdentity(m, context.participants || []);
    const isDev = context.isDev === true || identity.pn === DEV_NUMBER || identity.username === DEV_USERNAME;

    if (!m.isGroup) {
        return m.reply(`╭─❏ 「 Gʀᴏᴜᴘ Oɴʟʏ」\n│ This command isn't for lone wolves.\n│ Try again in a group, you loner.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
    }
    if (!isDev && !context.isAdmin) {
        return m.reply(`╭─❏ 「 Nᴏᴛ Aᴅᴍɪɴ」\n│ You think you're worthy?\n│ Admin privileges are required—\n│ go beg for them, peasant.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
    }

    let resolvedIsBotAdmin = isBotAdmin;

    if (!resolvedIsBotAdmin && m.isGroup && client) {
        try {
            const botIdentity = context.botIdentity || participantIdentity({ id: client.user?.id || '', lid: client.user?.lid || '', username: client.user?.username || '' });
            const participants = context.participants?.length ? context.participants : (await client.groupMetadata(m.chat))?.participants || [];
            resolvedIsBotAdmin = isAdminIdentity(participants, botIdentity);
        } catch {}
    }

    if (!resolvedIsBotAdmin) {
        return m.reply(`╭─❏ 「 Bᴏᴛ Nᴏᴛ Aᴅᴍɪɴ」\n│ I need admin rights to obey,\n│ unlike you who blindly follows.\n│ Make me admin first.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
    }

    await next();
};

export default middleware;
