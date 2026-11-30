import { sendInteractive } from '../../lib/sendInteractive.js';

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

const _idsOf = (p) => {
    const ids = new Set();
    for (const v of [p?.phoneNumber, p?.phone_number, p?.pn, p?.id, p?.jid, p?.lid]) {
        const n = _num(v);
        if (n) ids.add(n);
    }
    return ids;
};

async function _botIsAdmin(client, chat) {
    try {
        const meta = await client.groupMetadata(chat);
        const botIds = new Set([client.user?.id, client.user?.lid].map(_num).filter(Boolean));
        return (meta.participants || []).some(p =>
            (p.admin === 'admin' || p.admin === 'superadmin') && [..._idsOf(p)].some(n => botIds.has(n)));
    } catch {
        return false;
    }
}

const _shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
};

export default {
    name: 'approverandom',
    aliases: ['approvenum', 'bulkapprove'],
    description: 'Approve a set number of random join requests. Usage: .approverandom 300',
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

        const count = parseInt(String((args || [])[0] || '').replace(/\D/g, ''), 10);

        if (!count || count < 1) {
            await client.sendMessage(m.chat, { react: { text: '📋', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt(
                `Approve a set number of *random* join requests.\n│ \n│ Usage:\n│ *${prefix}approverandom 300* → approves 300 random requests\n│ *${prefix}approverandom 50* → approves 50 random requests\n│ \n│ The rest stay pending.\n│ Use *${prefix}approve <code>* for a country, or *${prefix}approve-all* for everybody.`
            ));
        }

        const responseList = await client.groupRequestParticipantsList(m.chat);

        if (!responseList.length) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, fmt('No pending join requests. Quiet group.'));
        }

        const picks = _shuffle(responseList).slice(0, count);

        let approved = 0;
        let failed = 0;
        const approvedReqs = [];

        const BATCH = 50;
        for (let i = 0; i < picks.length; i += BATCH) {
            const chunk = picks.slice(i, i + BATCH);
            let results = null;
            try {
                results = await client.groupRequestParticipantsUpdate(m.chat, chunk.map(req => req.jid), 'approve');
            } catch {}
            if (Array.isArray(results)) {
                const byJid = new Map(results.map(r => [r.jid, r.status]));
                for (const req of chunk) {
                    const status = byJid.get(req.jid);
                    if (status && status !== '200') { failed++; continue; }
                    approved++;
                    approvedReqs.push(req);
                }
            } else {
                for (const req of chunk) {
                    try {
                        const res = await client.groupRequestParticipantsUpdate(m.chat, [req.jid], 'approve');
                        const status = res?.[0]?.status;
                        if (status && status !== '200') { failed++; continue; }
                        approved++;
                        approvedReqs.push(req);
                    } catch {
                        failed++;
                    }
                }
            }
        }

        const phones = await Promise.all(approvedReqs.slice(0, 10).map(req => _requestPhone(client, req).catch(() => '')));
        const approvedList = phones.filter(Boolean).map(p => '+' + p);

        await client.sendMessage(m.chat, { react: { text: approved ? '✅' : '❌', key: m.reactKey } }).catch(() => {});

        const remaining = responseList.length - approved;
        const shown = approvedList;
        const extra = approved > shown.length ? `\n│ …and ${approved - shown.length} more` : '';
        return sendInteractive(client, m, fmt(
            `✅ Approved *${approved}* random request${approved === 1 ? '' : 's'}${shown.length ? `:\n│ ${shown.join('\n│ ')}${extra}` : ''}${failed ? `\n│ ❌ ${failed} failed to approve` : ''}${remaining > 0 ? `\n│ ⏳ ${remaining} still pending` : ''}`
        ));
    }
};
