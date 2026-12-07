import { sendInteractive } from '../../lib/sendInteractive.js';
import { listGroupStatuses, removeGroupStatuses } from '../../lib/groupStatusStore.js';

const fmt = (msg) => `╭─❏ 「 DELETE GC STATUS 」\n│ ${msg}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

const _num = (jid) => (jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');

const _isStatusId = (s) => /^[0-9a-f]{16,}$/i.test(s || '') && (/[a-f]/i.test(s) || s.length >= 20);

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
    description: 'Delete group statuses in a group. Usage: reply to a status with .dgs, or .dgc (in group), .dgc list, .dgc <number>, .dgc <statusId>, or .dgc <groupJid>',
    run: async (context) => {
        const { client, m, args, prefix, Owner, isAdmin, isBotAdmin } = context;

        const quotedCtx = m.msg?.contextInfo || {};
        const quotedChat = quotedCtx.remoteJid || m.quoted?.chat || '';
        let target = (args[0] || '').trim();
        if (_isStatusId(target)) target = '';
        if (target && !target.endsWith('@g.us')) {
            const digits = target.replace(/\D/g, '');
            target = digits.length >= 10 ? `${digits}@g.us` : '';
        }
        if (!target) target = (quotedChat && quotedChat.endsWith('@g.us')) ? quotedChat : m.chat;

        if (!target?.endsWith('@g.us')) {
            return sendInteractive(client, m, fmt(`Give me a group JID.\n│ Usage: *${prefix}dgc <groupJid>*\n│ or run it inside the group.`));
        }

        const inTarget = target === m.chat;
        if (inTarget) {
            if (!Owner && !isAdmin) {
                return sendInteractive(client, m, fmt('Admins only.'));
            }
            if (!isBotAdmin) {
                return sendInteractive(client, m, fmt('Make me admin first so I can delete statuses.'));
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
                return sendInteractive(client, m, fmt('You are not an admin in that group.'));
            }
            if (!botAdmin) {
                return sendInteractive(client, m, fmt('I am not an admin in that group, so I cannot delete its statuses.'));
            }
        }

        const quotedId = m.quoted?.id || quotedCtx.stanzaId || '';
        const quotedParticipant = quotedCtx.participant || m.quoted?.sender || '';
        const quotedFromMe = !!m.quoted?.fromMe;
        if (m.quoted && quotedId && target.endsWith('@g.us')) {
            const isStatusQuote = /groupStatus/i.test(m.quoted?.mtype || '');
            await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
            try {
                if (isStatusQuote) {
                    await deleteOne(client, target, { id: quotedId, participant: quotedParticipant, fromMe: quotedFromMe });
                } else {
                    await client.sendMessage(target, {
                        delete: {
                            remoteJid: target,
                            fromMe: quotedFromMe,
                            id: quotedId,
                            ...(quotedFromMe ? {} : { participant: quotedParticipant })
                        }
                    });
                }
                removeGroupStatuses(target, [quotedId]);
                await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, fmt('Deleted that group status.'));
            } catch (e) {
                console.error('[DELETEGCSTATUS] reply delete failed:', quotedId, e?.message || e);
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                return sendInteractive(client, m, fmt('Could not delete that status.\n│ It may already be gone, or I may not have the rights to remove it.'));
            }
        }

        const entries = listGroupStatuses(target);
        if (!entries.length) {
            return sendInteractive(client, m, fmt('No group statuses on record for this group.\n│ I only see statuses posted while I am online.\n│ To delete one I never saw, reply to the status with .dgs instead.'));
        }

        const firstArg = (args[0] || '').trim().toLowerCase();
        const secondArg = (args[1] || '').trim();
        const listArg = firstArg === 'list' || secondArg.toLowerCase() === 'list';
        const pickArg = /^\d+$/.test(firstArg) ? Number(firstArg) : (/^\d+$/.test(secondArg) ? Number(secondArg) : 0);

        if (listArg) {
            const _time = (ts) => {
                try { return new Date(ts).toLocaleString('en-KE', { timeZone: 'Africa/Nairobi', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
            };
            const lines = [`Group statuses on record (${entries.length}):`, '│ '];
            [...entries].reverse().slice(0, 10).forEach((e, i) => {
                const who = e.sender || (e.participant || '').split('@')[0].split(':')[0] || 'Unknown';
                lines.push(`│ ${i + 1}. ${e.type || 'status'} — ${who} — ${_time(e.ts)}`);
            });
            lines.push('│ ', `│ Use .dgs <number> to delete just one, or .dgs to delete them all.`);
            return sendInteractive(client, m, fmt(lines.join('\n')));
        }

        const idArg = _isStatusId(firstArg) ? firstArg.toUpperCase() : (_isStatusId(secondArg) ? secondArg.toUpperCase() : '');
        let toDelete;
        if (idArg) {
            const hit = entries.find(e => (e.id || '').toUpperCase() === idArg);
            if (!hit) {
                return sendInteractive(client, m, fmt('That status ID is not on record for this group.\n│ Reply to the status with .dgs to delete it instead.'));
            }
            toDelete = [hit];
        } else {
            toDelete = pickArg > 0 ? [entries[entries.length - pickArg]].filter(Boolean) : entries;
        }
        if (pickArg > 0 && !idArg && !toDelete.length) {
            return sendInteractive(client, m, fmt(`That number is out of range.\n│ This group only has ${entries.length} status${entries.length === 1 ? '' : 'es'} on record.\n│ Try .dgs list to see them.`));
        }

        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});

        const done = [];
        let failed = 0;
        for (const entry of toDelete) {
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
