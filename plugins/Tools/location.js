import { sendInteractive } from '../../lib/sendInteractive.js';

const fmt = (msg) => `╭─❏ 「 LOCATION 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

export default {
    name: 'location',
    aliases: ['loc', 'pinlocation', 'sendlocation'],
    description: 'Send a location pin. Usage: .location <lat> <lng> [name]',
    run: async (context) => {
        const { client, m, args, prefix } = context;
        const lat = parseFloat(args[0]);
        const lng = parseFloat(args[1]);
        const name = args.slice(2).join(' ') || 'Location';
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Usage: *${prefix}location <lat> <lng> [name]*\n│ Example: ${prefix}location -1.2921 36.8219 Nairobi`));
        }
        try {
            await client.sendMessage(m.chat, { location: { degreesLatitude: lat, degreesLongitude: lng, name } });
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        } catch (e) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Failed to send location: ${e?.message || e}`));
        }
    }
};
