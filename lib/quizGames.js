import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { senderIdentity } from './targetResolver.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data', 'quiz');
const FOOTER = '> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧';

export const QUIZ_TYPES = {
    logo: { title: 'GUESS THE LOGO', file: 'logo.json', timeout: 120000 },
    anime: { title: 'GUESS THE ANIME CHARACTER', file: 'anime.json', timeout: 120000 },
    food: { title: 'GUESS THE FOOD', file: 'food.json', timeout: 120000 },
    flag: { title: 'GUESS THE FLAG', file: 'flag.json', timeout: 120000 },
    word: { title: 'GUESS THE WORD', file: 'word.json', timeout: 120000 },
    family100: { title: 'FAMILY 100', file: 'family100.json', timeout: 180000 }
};

const sessions = new Map();
const dataCache = new Map();

const box = (title, lines) => `╭─❏ 「 ${title}」\n${lines.map(line => `│ ${line}`).join('\n')}\n╰───────────────\n${FOOTER}`;

export const normalizeAnswer = (value) => String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const levenshtein = (a, b) => {
    const rows = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) rows[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            rows[i][j] = Math.min(
                rows[i - 1][j] + 1,
                rows[i][j - 1] + 1,
                rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
            );
        }
    }
    return rows[a.length][b.length];
};

export const similarity = (a, b) => {
    const left = normalizeAnswer(a);
    const right = normalizeAnswer(b);
    if (!left || !right) return 0;
    if (left === right) return 1;
    return 1 - levenshtein(left, right) / Math.max(left.length, right.length);
};

const loadData = (type) => {
    if (!dataCache.has(type)) {
        const raw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, QUIZ_TYPES[type].file), 'utf8'));
        dataCache.set(type, Array.isArray(raw) ? raw : []);
    }
    return dataCache.get(type);
};

const maskAnswer = (answer) => String(answer).replace(/[aeiou]/gi, '_');

const questionLines = (session, prefix) => {
    const entry = session.entry;
    const lines = [];
    if (session.type === 'logo') lines.push('🏷️ Which logo is this?');
    if (session.type === 'anime') lines.push('🎌 Who is this anime character?');
    if (session.type === 'food') lines.push(`🍽️ Guess this dish${entry.origin ? ` from ${entry.origin}` : ''}.`);
    if (session.type === 'flag') lines.push(`${entry.emoji} Which country is this flag?`);
    if (session.type === 'word') lines.push(`🔤 Unscramble: *${entry.scrambled}*`, `📌 Category: ${entry.category}`);
    if (session.type === 'family100') {
        lines.push(`❓ ${entry.question}`, `📌 ${entry.answers.length} answers to find.`);
        entry.answers.forEach((answer, i) => {
            const found = session.found[i];
            lines.push(found ? `${i + 1}. ${answer} — ${found.label}` : `${i + 1}. ???`);
        });
    }
    lines.push('', `⏱️ ${Math.round(session.timeout / 1000)} seconds. Reply to this message or just type your answer.`, `💡 ${prefix}hint  🏳️ ${prefix}surrender`);
    return lines;
};

const endSession = (chat) => {
    const session = sessions.get(chat);
    if (session?.timer) clearTimeout(session.timer);
    sessions.delete(chat);
    return session;
};

export const getQuizSession = (chat) => sessions.get(chat) || null;

const sendBox = async (client, m, title, lines, mentions) => {
    const content = { text: box(title, lines) };
    if (mentions?.length) content.mentions = mentions;
    return client.sendMessage(m.chat, content);
};

const react = async (client, m, text) => {
    if (!m.reactKey) return;
    await client.sendMessage(m.chat, { react: { text, key: m.reactKey } }).catch(() => {});
};

export const startQuiz = async (context, type) => {
    const { client, m } = context;
    const prefix = context.prefix || '.';
    const meta = QUIZ_TYPES[type];
    if (!meta) return null;
    const existing = sessions.get(m.chat);
    if (existing) {
        await react(client, m, '❌');
        return sendBox(client, m, meta.title, [
            'A quiz is already running in this chat.',
            `Finish it first, or ${prefix}surrender to end it.`
        ]);
    }
    const data = loadData(type);
    if (!data.length) {
        await react(client, m, '❌');
        return sendBox(client, m, meta.title, ['No questions loaded for this quiz.']);
    }
    const entry = data[Math.floor(Math.random() * data.length)];
    const identity = senderIdentity(m, context.participants || context.groupMetadata?.participants || []);
    const session = {
        type,
        entry,
        answers: type === 'family100' ? entry.answers : [entry.answer],
        found: type === 'family100' ? entry.answers.map(() => null) : [],
        msgId: '',
        timeout: meta.timeout,
        startedBy: identity.label,
        timer: null
    };
    sessions.set(m.chat, session);
    session.timer = setTimeout(async () => {
        if (sessions.get(m.chat) !== session) return;
        endSession(m.chat);
        const reveal = type === 'family100'
            ? session.answers.map((answer, i) => `${i + 1}. ${answer}${session.found[i] ? ` — ${session.found[i].label}` : ''}`)
            : [`The answer was *${entry.answer}*.`];
        await sendBox(client, m, meta.title, ['⏰ Time up!', ...reveal]).catch(() => {});
    }, meta.timeout);
    if (typeof session.timer.unref === 'function') session.timer.unref();
    const caption = box(meta.title, questionLines(session, prefix));
    let sent = null;
    if (entry.img) {
        sent = await client.sendMessage(m.chat, { image: { url: entry.img }, caption }).catch(() => null);
    }
    if (!sent) {
        const fallback = entry.img
            ? box(meta.title, [...questionLines(session, prefix), '', '🖼️ Image failed to load, use the hint.'])
            : caption;
        sent = await client.sendMessage(m.chat, { text: fallback }).catch(() => null);
    }
    session.msgId = sent?.key?.id || '';
    return sent;
};

const revealLines = (session) => session.type === 'family100'
    ? session.answers.map((answer, i) => `${i + 1}. ${answer}${session.found[i] ? ` — ${session.found[i].label}` : ''}`)
    : [`The answer was *${session.entry.answer}*.`];

export const quizHint = async (context) => {
    const { client, m } = context;
    const session = sessions.get(m.chat);
    if (!session) {
        await react(client, m, '❌');
        return sendBox(client, m, 'QUIZ', ['No quiz running in this chat.']);
    }
    const meta = QUIZ_TYPES[session.type];
    if (session.type === 'family100') {
        const left = session.answers.filter((_, i) => !session.found[i]);
        const pick = left[Math.floor(Math.random() * left.length)];
        return sendBox(client, m, meta.title, [
            `💡 One left answer looks like: *${maskAnswer(pick)}*`,
            `📌 ${left.length} of ${session.answers.length} still hidden.`
        ]);
    }
    return sendBox(client, m, meta.title, [`💡 Hint: *${maskAnswer(session.entry.answer)}*`]);
};

export const quizSurrender = async (context) => {
    const { client, m } = context;
    const session = endSession(m.chat);
    if (!session) {
        await react(client, m, '❌');
        return sendBox(client, m, 'QUIZ', ['No quiz running in this chat.']);
    }
    await react(client, m, '🏳️');
    return sendBox(client, m, QUIZ_TYPES[session.type].title, ['🏳️ You gave up.', ...revealLines(session)]);
};

export const handleQuizMessage = async ({ client, m, body, prefix = '.', participants = [] }) => {
    const session = sessions.get(m?.chat);
    if (!session || !client || !m) return false;
    const text = String(body || '').trim();
    if (!text) return false;
    if (prefix && text.startsWith(prefix)) return false;
    if (session.msgId && m.key?.id === session.msgId) return false;
    const quotedQuiz = !!(session.msgId && m.quoted?.id === session.msgId);
    const lower = text.toLowerCase();
    const meta = QUIZ_TYPES[session.type];
    if (/^(surrender|give ?up|nyerah|menyerah)$/.test(lower)) {
        await quizSurrender({ client, m, prefix });
        return true;
    }
    if (/^(hint|clue)$/.test(lower)) {
        await quizHint({ client, m, prefix });
        return true;
    }
    const identity = senderIdentity(m, participants);
    const guess = normalizeAnswer(text);
    if (!guess) return false;
    const index = session.answers.findIndex(answer => normalizeAnswer(answer) === guess);
    if (index >= 0) {
        if (session.type === 'family100') {
            if (session.found[index]) {
                if (quotedQuiz) await sendBox(client, m, meta.title, [`Already found: *${session.answers[index]}*`]);
                return true;
            }
            session.found[index] = { label: identity.label, mentionJid: identity.mentionJid || '' };
            await react(client, m, '✅');
            const left = session.found.filter(found => !found).length;
            if (left === 0) {
                endSession(m.chat);
                await sendBox(client, m, meta.title, [
                    `✅ ${identity.label} found the last one: *${session.answers[index]}*`,
                    '🎉 All answers found!',
                    ...revealLines(session)
                ], [identity.mentionJid].filter(Boolean));
            } else {
                await sendBox(client, m, meta.title, [
                    `✅ Correct, ${identity.label}: *${session.answers[index]}*`,
                    `📌 ${left} still hidden.`,
                    ...questionLines(session, prefix).slice(2, 2 + session.answers.length)
                ], [identity.mentionJid].filter(Boolean));
            }
            return true;
        }
        endSession(m.chat);
        await react(client, m, '✅');
        await sendBox(client, m, meta.title, [
            `✅ Correct, ${identity.label}!`,
            `The answer was *${session.entry.answer}*.`
        ], [identity.mentionJid].filter(Boolean));
        return true;
    }
    const close = session.answers.some((answer, i) => {
        if (session.type === 'family100' && session.found[i]) return false;
        return similarity(guess, answer) >= 0.72;
    });
    if (quotedQuiz) {
        await react(client, m, '❌');
        await sendBox(client, m, meta.title, close
            ? ['🤏 Close! You are almost there.']
            : ['❌ Wrong. Try again, or ask for a hint.']);
        return true;
    }
    return false;
};
