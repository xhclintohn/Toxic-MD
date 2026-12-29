import { senderIdentity, identityKeys } from '../../lib/targetResolver.js';
import { getAttendance, startAttendance, checkInAttendance, deleteAttendance } from '../../lib/attendanceStore.js';

const FOOTER = '> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧';
const box = (lines) => `╭─❏ 「 ATTENDANCE 」\n${lines.map(line => `│ ${line}`).join('\n')}\n╰───────────────\n${FOOTER}`;

const identityOf = (context) => {
    const identity = senderIdentity(context.m, context.participants || context.groupMetadata?.participants || []);
    return {
        label: identity.label,
        mentionJid: identity.mentionJid || '',
        keys: [...new Set([...identityKeys(identity), identity.pn ? 'pn:' + identity.pn : '', identity.lid ? 'lid:' + identity.lid : ''].filter(Boolean))]
    };
};

const listLines = (session, prefix) => {
    const date = new Date(session.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Nairobi' });
    const lines = [`📅 ${date}`];
    if (session.title) lines.push(`📌 ${session.title}`);
    lines.push(`👥 Present: ${session.members.length}`);
    if (session.members.length) {
        session.members.forEach((member, i) => lines.push(`${i + 1}. ${member.label}`));
    } else {
        lines.push('Nobody yet. Be the first.');
    }
    lines.push('', `✋ Check in: ${prefix}absen`, `🗑️ End it: ${prefix}hapusabsen`);
    return lines;
};

const send = async (context, lines, mentions) => {
    const content = { text: box(lines) };
    if (mentions?.length) content.mentions = mentions;
    return context.client.sendMessage(context.m.chat, content);
};

const groupOnly = async (context) => {
    if (context.m.isGroup) return false;
    await context.client.sendMessage(context.m.chat, { react: { text: '❌', key: context.m.reactKey } }).catch(() => {});
    await send(context, ['Group only command.']);
    return true;
};

const adminOnly = async (context) => {
    if (context.isAdmin || context.Owner) return false;
    await context.client.sendMessage(context.m.chat, { react: { text: '❌', key: context.m.reactKey } }).catch(() => {});
    await send(context, ['Admins only for this one.']);
    return true;
};

export default [
    {
        name: 'startattendance',
        aliases: ['mulaiabsen', 'startabsen', 'openattendance'],
        description: 'Start a group attendance session',
        run: async (context) => {
            if (await groupOnly(context)) return;
            if (await adminOnly(context)) return;
            const prefix = context.prefix || '.';
            const existing = getAttendance(context.m.chat);
            if (existing) {
                await context.client.sendMessage(context.m.chat, { react: { text: '❌', key: context.m.reactKey } }).catch(() => {});
                return send(context, ['Attendance is already running.', '', ...listLines(existing, prefix)]);
            }
            const session = startAttendance(context.m.chat, context.text || '', identityOf(context));
            await context.client.sendMessage(context.m.chat, { react: { text: '✅', key: context.m.reactKey } }).catch(() => {});
            return send(context, ['📋 Attendance started!', '', ...listLines(session, prefix)]);
        }
    },
    {
        name: 'attendance',
        aliases: ['absen', 'hadir', 'present', 'checkin'],
        description: 'Check in to the group attendance',
        run: async (context) => {
            if (await groupOnly(context)) return;
            const prefix = context.prefix || '.';
            const me = identityOf(context);
            const { session, already } = checkInAttendance(context.m.chat, me);
            if (!session) {
                await context.client.sendMessage(context.m.chat, { react: { text: '❌', key: context.m.reactKey } }).catch(() => {});
                return send(context, ['No attendance running.', `An admin can start one with ${prefix}mulaiabsen`]);
            }
            await context.client.sendMessage(context.m.chat, { react: { text: already ? '❌' : '✅', key: context.m.reactKey } }).catch(() => {});
            return send(context, [
                already ? `✋ ${me.label}, you already checked in.` : `✅ ${me.label} checked in.`,
                '',
                ...listLines(session, prefix)
            ], session.members.map(member => member.mentionJid).filter(Boolean));
        }
    },
    {
        name: 'checkattendance',
        aliases: ['cekabsen', 'listabsen', 'absenlist'],
        description: 'Show the attendance list',
        run: async (context) => {
            if (await groupOnly(context)) return;
            const prefix = context.prefix || '.';
            const session = getAttendance(context.m.chat);
            if (!session) {
                await context.client.sendMessage(context.m.chat, { react: { text: '❌', key: context.m.reactKey } }).catch(() => {});
                return send(context, ['No attendance running.', `An admin can start one with ${prefix}mulaiabsen`]);
            }
            return send(context, listLines(session, prefix), session.members.map(member => member.mentionJid).filter(Boolean));
        }
    },
    {
        name: 'deleteattendance',
        aliases: ['hapusabsen', 'endattendance', 'closeattendance'],
        description: 'End the group attendance session',
        run: async (context) => {
            if (await groupOnly(context)) return;
            if (await adminOnly(context)) return;
            const session = deleteAttendance(context.m.chat);
            if (!session) {
                await context.client.sendMessage(context.m.chat, { react: { text: '❌', key: context.m.reactKey } }).catch(() => {});
                return send(context, ['No attendance running.']);
            }
            await context.client.sendMessage(context.m.chat, { react: { text: '✅', key: context.m.reactKey } }).catch(() => {});
            return send(context, [
                '🗑️ Attendance closed.',
                `👥 Final count: ${session.members.length}`,
                ...session.members.map((member, i) => `${i + 1}. ${member.label}`)
            ], session.members.map(member => member.mentionJid).filter(Boolean));
        }
    }
];
