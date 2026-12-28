import { resolveTargetIdentity } from '../../lib/targetResolver.js';
import { sendInteractive } from '../../lib/sendInteractive.js';

const digits = (jid) => (jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const looksLikeNumber = (s) => !s || /^\+?[\d\s\-()]+$/.test(String(s).trim());

export default {
    name: 'lookup',
    aliases: ['stalk', 'userinfo'],
    description: 'Look up a user by reply, tag or number: username, name, LID, JID and phone.',
    run: async (context) => {
        const { client, m, store } = context;
        try {
            await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });
            let participants = [];
            if (m.isGroup) {
                try {
                    const meta = await client.groupMetadata(m.chat);
                    participants = meta?.participants || [];
                } catch {}
            }
            const target = await resolveTargetIdentity(client, context, { participants, allowSelfFallback: true, allowUsernameOnly: true });
            if (!target) throw new Error('no target');
            
            let name = '';
            const forms = [target.pnJid, target.lidJid, target.participantJid].filter(Boolean);
            const same = (a) => a && forms.some(f => digits(f) && digits(f) === digits(a));
            if (same(m.sender) && m.pushName) name = m.pushName;
            if (!name && m.quoted && same(m.quoted.sender)) {
                try {
                    const q = await m.getQuotedObj();
                    if (q?.pushName) name = q.pushName;
                } catch {}
            }
            if (!name && store?.contacts) {
                for (const j of forms) {
                    const c = store.contacts[j];
                    const cand = c?.name || c?.notify || c?.verifiedName || c?.pushName || '';
                    if (cand && !looksLikeNumber(cand)) { name = cand; break; }
                }
            }
            if (!name && target.participant) {
                const cand = target.participant.name || target.participant.notify || '';
                if (cand && !looksLikeNumber(cand)) name = cand;
            }
            if (!name) {
                try {
                    const cand = await client.getName(target.pnJid || target.mentionJid);
                    if (cand && !looksLikeNumber(cand)) name = cand;
                } catch {}
            }
            if (!name) name = target.username || 'Unknown';
            const lines = [
                '╭─❏ 「 LOOKUP 」',
                `│  *Lookup For - 〔 ${target.label || '@unknown'} 〕*`,
                '│',
                `│  *Username:* ${target.username ? '@' + target.username : 'Not set'}`,
                `│  *Name:* ${name}`,
                `│  *LID:* ${target.lid || 'Unknown'}`,
                `│  *JID:* ${target.pnJid || 'Unknown'}`,
                `│  *LID JID:* ${target.lidJid || 'Unknown'}`,
                `│  *PhoneNum (PN):* ${target.pn ? '+' + target.pn : 'Unknown'}`,
                '╰───────────────',
                '> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧'
            ];
            await client.sendMessage(m.chat, { text: lines.join('\n'), mentions: [target.mentionJid].filter(Boolean) });
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
        } catch (error) {
            console.error('Lookup error:', error.message);
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            await sendInteractive(client, m, `╭─❏ 「 LOOKUP 」\n│ Lookup failed.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }
    }
};
