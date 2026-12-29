import { handleQuizMessage } from '../lib/quizGames.js';

export default async function quizgames({ client, m, body, prefix, participants }) {
    return handleQuizMessage({ client, m, body, prefix, participants });
}
