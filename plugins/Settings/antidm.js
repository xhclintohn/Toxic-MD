import { getSettings, updateSetting } from '../../database/config.js';
import ownerMiddleware from '../../utils/botUtil/Ownermiddleware.js';
import { sendInteractive } from '../../lib/sendInteractive.js';

export default async (context) => {
    await ownerMiddleware(context, async () => {
        const { client, m, args, prefix } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

        const fmt = (msg) =>
            `╭─❏ 「 ANTIDM 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

        try {
            const settings = await getSettings();
            const value = (args || []).join(' ').toLowerCase().trim();
            const _ON = new Set(['on', 'enable', 'enabled', 'activate', 'activated', 'true', '1', 'yes', 'start']);
            const _OFF = new Set(['off', 'disable', 'disabled', 'deactivate', 'deactivated', 'false', '0', 'no', 'stop']);

            if (_ON.has(value) || _OFF.has(value)) {
                const action = _ON.has(value);
                if (!!settings.antidm === action) {
                    await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                    return await sendInteractive(client, m, fmt(`AntiDM is already ${action ? 'ON' : 'OFF'}.\n│ \n│ 📌 Usage: ${prefix}antidm on | ${prefix}antidm off`));
                }
                await updateSetting('antidm', action);
                await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
                return await sendInteractive(client, m, fmt(action
                    ? `AntiDM ON! 🚫 Anyone who texts me privately gets blocked immediately.\n│ Owner, dev and sudo numbers are safe.\n│ \n│ 📌 Usage: ${prefix}antidm on | ${prefix}antidm off`
                    : `AntiDM OFF. Private messages are welcome again.\n│ \n│ 📌 Usage: ${prefix}antidm on | ${prefix}antidm off`));
            }

            await client.sendMessage(m.chat, { react: { text: '📋', key: m.reactKey } });
            await sendInteractive(client, m, fmt(`Status: ${settings.antidm ? 'ON ✅' : 'OFF ❌'}\n│ When ON, anyone texting the bot privately is blocked immediately.\n│ Owner, dev and sudo numbers are never blocked.\n│ \n│ To turn ON:  ${prefix}antidm on\n│ To turn OFF: ${prefix}antidm off`));
        } catch (error) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            await sendInteractive(client, m, fmt(`Something broke: ${error.message || 'Try again later.'}`));
        }
    });
};
