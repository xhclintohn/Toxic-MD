import { sendInteractive } from '../../lib/sendInteractive.js';
import { participantIdentity, matchesIdentity } from '../../lib/targetResolver.js';
import { primeGroupUsernames } from '../../lib/usernameResolver.js';

const fmt = (msg) => `╭─❏ 「 APPROVE 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

const _num = (jid) => (jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');

async function _requestPhone(client, req) {
    const direct = req.phone_number || req.phoneNumber || req.pn || '';
    if (direct) {
        const n = _num(direct);
        if (n) return n;
    }
    const jid = req.jid || '';
    if (jid.endsWith('@s.whatsapp.net')) return _num(jid);
    if (jid.endsWith('@lid') && client.signalRepository?.lidMapping?.getPNForLID) {
        try {
            const pn = await client.signalRepository.lidMapping.getPNForLID(jid);
            if (pn) return _num(pn);
        } catch {}
    }
    return '';
}

async function _botIsAdmin(client, chat) {
    try {
        const meta = await client.groupMetadata(chat);
        const botIdentity = participantIdentity({ id: client.user?.id || '', lid: client.user?.lid || '', username: client.user?.username || '' });
        return (meta.participants || []).some(p =>
            (p.admin === 'admin' || p.admin === 'superadmin') && matchesIdentity(participantIdentity(p), botIdentity));
    } catch {
        return false;
    }
}

const _requestLabel = (req, phone) => {
    const identity = participantIdentity({ id: req.jid || '', phoneNumber: phone || req.phone_number || req.phoneNumber || req.pn || '', username: req.username || req.userName || '' });
    if (identity.username) return '@' + identity.username;
    if (identity.pn) return '+' + identity.pn;
    return identity.label;
};

export default {
    name: 'approve',
    aliases: ['approvecode', 'approvecountry'],
    description: 'Approve join requests from specific country codes. Usage: .approve 254',
    run: async (context) => {
        const { client, m, args, prefix, isBotAdmin, isAdmin } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

        if (!m.isGroup) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt('This command is for groups only.'));
        }

        if (!isAdmin) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt('Admins only. Nice try though.'));
        }

        if (!isBotAdmin && !(await _botIsAdmin(client, m.chat))) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt('Make me admin first, then we talk.'));
        }

        const codes = [...new Set((args || []).map(a => String(a).replace(/\D/g, '')).filter(c => c.length >= 1 && c.length <= 4))];

        if (!codes.length) {
            await client.sendMessage(m.chat, { react: { text: '📋', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(
                `Approve join requests by country code.\n│ \n│ Usage:\n│ *${prefix}approve 254* → Kenya only\n│ *${prefix}approve 234* → Nigeria only\n│ *${prefix}approve 256* → Uganda only\n│ *${prefix}approve 254 255* → multiple codes\n│ \n│ Everyone else stays pending.\n│ Use *${prefix}approve-all* for everybody.`
            ));
        }

        const responseList = await client.groupRequestParticipantsList(m.chat);

        if (!responseList.length) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt('No pending join requests. Quiet group.'));
        }

        const matched = [];
        let others = 0;
        let unknown = 0;

        const phones = await Promise.all(responseList.map(req => _requestPhone(client, req).catch(() => '')));
        responseList.forEach((req, i) => {
            const phone = phones[i];
            if (!phone) { unknown++; return; }
            if (codes.some(c => phone.startsWith(c))) matched.push({ req, phone });
            else others++;
        });

        if (!matched.length) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(
                `No pending requests from ${codes.map(c => '+' + c).join(', ')}.\n│ ${others} from other countries left pending.${unknown ? `\n│ ${unknown} with hidden numbers skipped.` : ''}`
            ));
        }

        await primeGroupUsernames(client, matched.map(({ req }) => ({ id: req.jid, username: req.username || '' })), { chat: m.chat }).catch(() => {});
        let approved = 0;
        let failed = 0;
        const approvedList = [];

        const BATCH = 50;
        for (let i = 0; i < matched.length; i += BATCH) {
            const chunk = matched.slice(i, i + BATCH);
            let results = null;
            try {
                results = await client.groupRequestParticipantsUpdate(m.chat, chunk.map(({ req }) => req.jid), 'approve');
            } catch {}
            if (Array.isArray(results)) {
                const byJid = new Map(results.map(r => [r.jid, r.status]));
                for (const { req, phone } of chunk) {
                    const status = byJid.get(req.jid);
                    if (status && status !== '200') { failed++; continue; }
                    approved++;
                    approvedList.push(_requestLabel(req, phone));
                }
            } else {
                for (const { req, phone } of chunk) {
                    try {
                        const res = await client.groupRequestParticipantsUpdate(m.chat, [req.jid], 'approve');
                        const status = res?.[0]?.status;
                        if (status && status !== '200') { failed++; continue; }
                        approved++;
                        approvedList.push(_requestLabel(req, phone));
                    } catch {
                        failed++;
                    }
                }
            }
        }

        await client.sendMessage(m.chat, { react: { text: approved ? '✅' : '❌', key: m.reactKey } }).catch(() => {});

        const shown = approvedList.slice(0, 15);
        const extra = approvedList.length > shown.length ? `\n│ …and ${approvedList.length - shown.length} more` : '';
        return sendInteractive(client, m, fmt(
            `✅ Approved *${approved}* from ${codes.map(c => '+' + c).join(', ')}${shown.length ? `:\n│ ${shown.join('\n│ ')}${extra}` : ''}${failed ? `\n│ ❌ ${failed} failed to approve` : ''}${others ? `\n│ ⏳ ${others} from other countries still pending` : ''}${unknown ? `\n│ ❓ ${unknown} with hidden numbers skipped` : ''}`
        ));
    }
};
