import { getGroupSettings, updateGroupSetting } from '../../database/config.js';
import { sendInteractive } from '../../lib/sendInteractive.js';

const fmt = (msg) => `╭─❏ 「 ANTIHIDETAG」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
const _ON = new Set(['on','enable','enabled','activate','true','1','yes','start','delete']);
const _WARN = new Set(['warn']);
const _OFF = new Set(['off','disable','disabled','deactivate','false','0','no','stop']);
const _KICK = new Set(['kick','remove','ban','hard','strict']);

export default {
    name: 'antihidetag',
    aliases: ['nohidetag','antihidetaggc','blockhidetag'],
    description: 'Toggle anti-hidetag: off / delete / warn / kick. Usage: .antihidetag on|off|kick',
    run: async (context) => {
        const { client, m, args, prefix } = context;
        if (!m.chat?.endsWith('@g.us')) return sendInteractive(client, m, fmt('This command is for groups only.'));
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
        const val = (args[0] || '').toLowerCase();
        const gs = await getGroupSettings(m.chat);
        const current = gs?.antihidetag || 'off';
        if (!val) {
            await client.sendMessage(m.chat, { react: { text: '📋', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Status: *${current.toUpperCase()}*\n│ \n│ Usage:\n│ *${prefix}antihidetag on* → delete hidden mass-tags\n│ *${prefix}antihidetag warn* → delete + warn\n│ *${prefix}antihidetag kick* → delete + kick\n│ *${prefix}antihidetag off* → disable`));
        }
        let newVal;
        if (_KICK.has(val)) newVal = 'kick';
        else if (_WARN.has(val)) newVal = 'warn';
        else if (_ON.has(val)) newVal = 'delete';
        else if (_OFF.has(val)) newVal = 'off';
        else {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(`Invalid option: *${val}*\nUse: *on*, *warn*, *kick*, or *off*`));
        }
        await updateGroupSetting(m.chat, 'antihidetag', newVal);
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        return sendInteractive(client, m, fmt(`Anti-Hidetag ${newVal === 'off' ? 'disabled ❌' : 'enabled in ' + newVal.toUpperCase() + ' mode 🦾'}`));
    }
};
