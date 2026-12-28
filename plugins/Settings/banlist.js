import ownerMiddleware from '../../utils/botUtil/Ownermiddleware.js';
import { getBannedUsers } from '../../database/config.js';
import { sendInteractive } from '../../lib/sendInteractive.js';
const displayEntry = (entry) => {
    const raw = String(entry || '').trim();
    if (!raw) return raw;
    if (raw.startsWith('@')) return raw;
    if (raw.startsWith('lid:')) return raw.slice(4) + '@lid';
    if (raw.endsWith('@lid') || raw.endsWith('@hosted.lid')) return raw.split(':')[0];
    const digits = raw.split('@')[0].split(':')[0].replace(/\D/g, '');
    if (digits && /^\+?[\d\s\-()]+$/.test(raw.replace(/@(s\.whatsapp\.net|hosted|c\.us)$/, ''))) return '+' + digits;
    return '@' + raw.replace(/^@/, '');
};


export default async (context) => {
    await ownerMiddleware(context, async () => {
        const { client, m } = context;

        const bannedUsers = await getBannedUsers();

        if (!bannedUsers || bannedUsers.length === 0) {
            await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return await sendInteractive(client, m, 
                `` +
                `╭─❏ 「 BAN LIST」
` +
                `│ \n` +
                `│ There are no banned users at the moment.\n` +
                `╰───────────────\n` +
                `> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`
            );
        }

        const list = bannedUsers.map((num, index) => `│ ${index + 1}. ${displayEntry(num)}`).join('\n');
        await sendInteractive(client, m, 
            `` +
            `╭─❏ 「 BAN LIST」
` +
            `│ \n` +
            `${list}\n` +
            `╰───────────────\n` +
            `> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`
        );
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
    });
};
