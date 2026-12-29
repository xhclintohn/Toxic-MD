import { similarity } from './quizGames.js';

export const suggestCommand = (name, candidates) => {
    const typed = String(name || '').toLowerCase().trim();
    if (typed.length < 3 || !Array.isArray(candidates)) return null;
    let best = null;
    let bestScore = 0;
    for (const candidate of candidates) {
        const word = String(candidate || '').toLowerCase();
        if (!word || word === typed) continue;
        if (Math.abs(word.length - typed.length) > 3) continue;
        const score = similarity(typed, word);
        if (score > bestScore) {
            bestScore = score;
            best = word;
        }
    }
    return bestScore >= 0.65 ? best : null;
};
