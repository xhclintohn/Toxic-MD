import { sendInteractive } from '../../lib/sendInteractive.js';
import { listGroupStatuses, removeGroupStatuses } from '../../lib/groupStatusStore.js';

const fmt = (msg) => `╭─❏ 「 DELETE GC STATUS 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

const _num = (jid) => (jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');

const _idsOf = (p) => {
    const ids = new Set();
    for (const v of [p?.phoneNumber, p?.phone_number, p?.pn, p?.id, p?.jid, p?.lid]) {
        const n = _num(v);
        if (n) ids.add(n);
    }
    return ids;
};

const _isAdminP = (p) => p.admin === 'admin' || p.admin === 'superadmin';

async function deleteOne(client, jid, entry) {
    if (entry.fromMe) {
        await client.sendMessage(jid, {
            delete: { remoteJid: jid, fromMe: true, id: entry.id }
        });
        return;
    }
    if (typeof client.deleteGroupStatus === 'function') {
        try {
            await client.deleteGroupStatus(jid, {
                id: entry.id,
                participant: entry.participant,
                fromMe: false
            });
            return;
        } catch (e) {
            console.error('[DELETEGCSTATUS] deleteGroupStatus failed, trying fallback:', e?.message || e);
        }
    }
    await client.sendMessage(jid, {
        delete: {
            remoteJid: jid,
            fromMe: false,
            id: entry.id,
            participant: entry.participant
        }
    });
}

export default {
    name: 'deletegcstatus',
    aliases: ['delgcstatus', 'delgcst', 'dgs', 'dgc'],
    description: 'Delete all group statuses in a group. Usage: .dgc (in group) or .dgc <groupJid>',
    run: async (context) => {
        const { client, m, args, prefix, Owner, isAdmin, isBotAdmin } = context;

        let target = (args[0] || '').trim();
        if (target && !target.endsWith('@g.us')) {
            const digits = target.replace(/\D/g, '');
            target = digits ? `${digits}@g.us` : '';
        }
        if (!target) target = m.chat;

        if (!target?.endsWith('@g.us')) {
            return sendInteractive(client, m, fmt(`Give me a group JID.\n│ Usage: *${prefix}dgc <groupJid>*\n│ or run it inside the group.`));
        }

        const inTarget = target === m.chat;
        if (inTarget) {
            if (!Owner && !isAdmin) {
                return sendInteractive(client, m, fmt('Admins only. 😤'));
            }
            if (!isBotAdmin) {
                return sendInteractive(client, m, fmt('Make me admin first so I can delete statuses. 😤'));
            }
        } else {
            let meta;
            try {
                meta = await client.groupMetadata(target);
            } catch {
                return sendInteractive(client, m, fmt(`Can't reach that group.\n│ Check the JID: *${target}*`));
            }
            const participants = meta.participants || [];
            const botIds = new Set([client.user?.id, client.user?.lid].map(_num).filter(Boolean));
            const senderIds = new Set([m.sender, m.key?.participant, m.key?.participantAlt].map(_num).filter(Boolean));
            const botAdmin = participants.some(p => _isAdminP(p) && [..._idsOf(p)].some(n => botIds.has(n)));
            const senderAdmin = participants.some(p => _isAdminP(p) && [..._idsOf(p)].some(n => senderIds.has(n)));
            if (!Owner && !senderAdmin) {
                return sendInteractive(client, m, fmt('You are not an admin in that group. 😤'));
            }
            if (!botAdmin) {
                return sendInteractive(client, m, fmt('I am not an admin in that group, so I cannot delete its statuses. 😤'));
            }
        }

        const entries = listGroupStatuses(target);
        if (!entries.length) {
            return sendInteractive(client, m, fmt('No group statuses on record for this group.\n│ I only see statuses posted while I am online.'));
        }

        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});

        const done = [];
        let failed = 0;
        for (const entry of entries) {
            try {
                await deleteOne(client, target, entry);
                done.push(entry.id);
            } catch (e) {
                failed++;
                console.error('[DELETEGCSTATUS] delete failed:', entry.id, e?.message || e);
            }
        }
        if (done.length) removeGroupStatuses(target, done);

        await client.sendMessage(m.chat, { react: { text: failed ? '⚠️' : '✅', key: m.reactKey } }).catch(() => {});
        return sendInteractive(client, m, fmt(
            `Deleted *${done.length}* group status${done.length === 1 ? '' : 'es'}.` +
            (failed ? `\n│ Failed: *${failed}* — check my admin rights.` : '')
        ));
    }
};
