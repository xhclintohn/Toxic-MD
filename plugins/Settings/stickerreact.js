import { getSettings, updateSetting } from '../../database/config.js';
import ownerMiddleware from '../../utils/botUtil/Ownermiddleware.js';
import { sendInteractive } from '../../lib/sendInteractive.js';
import { invalidateSettings } from '../../lib/settingsCache.js';

const ON_WORDS = ['on', 'enable', 'enabled', 'activate', 'true', '1', 'yes', 'start'];
const OFF_WORDS = ['off', 'disable', 'disabled', 'deactivate', 'false', '0', 'no', 'stop'];

const isOn = (settings) => {
    const value = settings?.stickerreact;
    if (value === false || value === 0) return false;
    if (typeof value === 'string' && OFF_WORDS.includes(value.toLowerCase().trim())) return false;
    return true;
};

export default async (context) => {
    await ownerMiddleware(context, async () => {
        const { client, m, args, prefix } = context;
        const fmt = (title, msg) =>
            `╭─❏ 「 ${title}」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
        try {
            const settings = await getSettings();
            const value = args.join(' ').toLowerCase().trim();
            if (ON_WORDS.includes(value) || OFF_WORDS.includes(value)) {
                const target = ON_WORDS.includes(value);
                if (isOn(settings) === target) {
                    await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                    return await sendInteractive(client, m, fmt('STICKERREACT', `Sticker reactions are already ${target ? 'ON ✅' : 'OFF ❌'}.\n│ \n│ 📌 Usage: ${prefix}stickerreact on | ${prefix}stickerreact off`));
                }
                await updateSetting('stickerreact', target);
                invalidateSettings();
                await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
                return await sendInteractive(client, m, fmt('STICKERREACT', target
                    ? `Sticker reactions ON ✅\n│ I will react with a sticker instead of an emoji everywhere, commands included. Emoji is the fallback if the sticker fails.\n│ \n│ 📌 Usage: ${prefix}stickerreact on | ${prefix}stickerreact off`
                    : `Sticker reactions OFF ❌\n│ Back to normal emoji reactions everywhere.\n│ \n│ 📌 Usage: ${prefix}stickerreact on | ${prefix}stickerreact off`));
            }
            await client.sendMessage(m.chat, { react: { text: '📋', key: m.reactKey } }).catch(() => {});
            await sendInteractive(client, m, `╭─❏ 「 STICKERREACT」\n│ Status: ${isOn(settings) ? 'ON ✅' : 'OFF ❌'}\n│ \n│ React with sticker instead of emoji, everywhere including commands. Emoji fallback if sticker fails, status reactions stay emoji.\n│ \n│ Turn ON:   ${prefix}stickerreact on\n│ Turn OFF:  ${prefix}stickerreact off\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        } catch (error) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            await sendInteractive(client, m, fmt('STICKERREACT', `Something broke: ${error.message || 'Try again later.'}`));
        }
    });
};
