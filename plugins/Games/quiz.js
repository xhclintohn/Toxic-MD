import { startQuiz, quizHint, quizSurrender } from '../../lib/quizGames.js';

const makeQuiz = (name, aliases, type, description) => ({
    name,
    aliases,
    description,
    run: async (context) => startQuiz(context, type)
});

export default [
    {
        name: 'quiz',
        aliases: ['quizzes', 'tebak', 'guessgame'],
        description: 'List quiz games',
        run: async (context) => {
            const { client, m, prefix } = context;
            const text = `╭─❏ 「 QUIZ GAMES 」
│ 🏷️ ${prefix}guesslogo — guess the logo
│ 🎌 ${prefix}guessanime — guess the character
│ 🍽️ ${prefix}guessfood — guess the dish
│ 🏳️ ${prefix}guessflag — guess the country flag
│ 🔤 ${prefix}guessword — unscramble the word
│ 👨‍👩‍👧 ${prefix}family100 — find all the answers
│
│ Type your answer in chat, or reply to the question.
│ 💡 ${prefix}hint   🏳️ ${prefix}surrender
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
            await client.sendMessage(m.chat, { text });
        }
    },
    makeQuiz('guesslogo', ['tebaklogo', 'logoguess', 'glogo'], 'logo', 'Guess the logo'),
    makeQuiz('guessanime', ['tebakanime', 'animeguess', 'ganime'], 'anime', 'Guess the anime character'),
    makeQuiz('guessfood', ['tebakmakanan', 'foodguess', 'gfood'], 'food', 'Guess the food'),
    makeQuiz('guessflag', ['tebakbendera', 'flagguess', 'gflag'], 'flag', 'Guess the flag'),
    makeQuiz('guessword', ['susunkata', 'tebakkata', 'wordguess', 'gword'], 'word', 'Unscramble the word'),
    makeQuiz('family100', ['family', 'fam100'], 'family100', 'Family 100 quiz'),
    {
        name: 'hint',
        aliases: ['quizhint', 'clue'],
        description: 'Hint for the running quiz',
        run: async (context) => quizHint(context)
    },
    {
        name: 'surrender',
        aliases: ['giveup', 'nyerah', 'menyerah', 'quizstop'],
        description: 'Give up the running quiz',
        run: async (context) => quizSurrender(context)
    }
];

