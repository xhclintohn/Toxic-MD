import { describeTarget, resolveTarget } from '../../lib/usernameResolver.js';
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

            const resolved = await resolveTarget(client, context, { participants }).catch(() => null);
            let target = resolved?.jid || null;
            if (!target && m.quoted?.sender) target = m.quoted.sender;
            if (!target && m.mentionedJid?.length) target = m.mentionedJid[0];
            if (!target) target = m.sender;

            const info = resolved?.jid === target ? resolved : await describeTarget(client, target, participants).catch(() => null);
            const phone = info?.phone || (target.endsWith('@lid') ? '' : digits(target));
            const username = info?.username || null;

            const normJid = (j) => {
                if (!j) return '';
                const str = String(j);
                const at = str.indexOf('@');
                return at === -1 ? str : str.slice(0, at).split(':')[0] + str.slice(at);
            };

            let lidJid = '';
            let pnJid = '';
            try {
                const lm = client.signalRepository?.lidMapping;
                if (target.endsWith('@lid')) {
                    lidJid = normJid(target);
                    const pn = lm ? await lm.getPNForLID(target) : null;
                    if (pn) pnJid = normJid(pn);
                } else {
                    pnJid = normJid(target);
                    const lid = lm ? await lm.getLIDForPN(target) : null;
                    if (lid) lidJid = normJid(lid);
                }
            } catch {}
            if (!pnJid && phone) pnJid = `${phone}@s.whatsapp.net`;
            if (!lidJid && target.endsWith('@lid')) lidJid = normJid(target);

            let name = '';
            const sameUser = (a, b) => {
                if (!a || !b) return false;
                const da = digits(a), db = digits(b);
                return da && db && da === db;
            };
            const targetForms = [target, pnJid, lidJid].filter(Boolean);
            const isSelf = targetForms.some(j => sameUser(j, m.sender) || sameUser(j, m.key?.participant) || sameUser(j, m.key?.participantAlt));
            if (isSelf && m.pushName) name = m.pushName;
            if (!name && m.quoted && targetForms.some(j => sameUser(j, m.quoted.sender))) {
                try {
                    const q = await m.getQuotedObj();
                    if (q?.pushName) name = q.pushName;
                } catch {}
            }
            if (!name && store?.contacts) {
                for (const j of [pnJid, lidJid, target]) {
                    const c = j && store.contacts[j];
                    const cand = c?.name || c?.notify || c?.verifiedName || c?.pushName || '';
                    if (cand && !looksLikeNumber(cand)) { name = cand; break; }
                }
            }
            if (!name && info?.participant) {
                const cand = info.participant.name || info.participant.notify || '';
                if (cand && !looksLikeNumber(cand)) name = cand;
            }
            if (!name) {
                try {
                    const cand = await client.getName(pnJid || target);
                    if (cand && !looksLikeNumber(cand)) name = cand;
                } catch {}
            }
            if (!name) name = username || 'Unknown';

            const lidNum = lidJid ? digits(lidJid) : '';
            const participantId = info?.participant?.id || info?.participant?.jid || '';
            const useLidMention = participantId.endsWith('@lid') && lidNum;
            const mentionDigits = useLidMention ? lidNum : (phone || lidNum);
            const mentionJid = useLidMention ? lidJid : (pnJid || lidJid);
            const lines = [
                '╭─❏ 「 LOOKUP 」',
                `│  *Lookup For - 〔 @${mentionDigits} 〕*`,
                '│',
                `│  *Username:* ${username ? '@' + username : 'Not set'}`,
                `│  *Name:* ${name}`,
                `│  *LID:* ${lidNum || 'Unknown'}`,
                `│  *JID:* ${pnJid || 'Unknown'}`,
                `│  *LID JID:* ${lidJid || 'Unknown'}`,
                `│  *PhoneNum (PN):* ${phone ? '+' + phone : 'Unknown'}`,
                '╰───────────────',
                '> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧'
            ];

            const mentions = [mentionJid].filter(Boolean);
            await client.sendMessage(m.chat, { text: lines.join('\n'), mentions });
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
        } catch (error) {
            console.error('Lookup error:', error.message);
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            await sendInteractive(client, m, `╭─❏ 「 LOOKUP 」\n│ Couldn't look that user up.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }
    }
};
