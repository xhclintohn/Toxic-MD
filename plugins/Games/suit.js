import { senderIdentity } from '../../lib/targetResolver.js';

const PICKS = {
    rock: { emoji: '✊', beats: 'scissors' },
    paper: { emoji: '✋', beats: 'rock' },
    scissors: { emoji: '✌️', beats: 'paper' }
};
const ALIASES = {
    batu: 'rock',
    kertas: 'paper',
    gunting: 'scissors',
    stone: 'rock',
    scissor: 'scissors'
};

export default {
    name: 'suit',
    aliases: ['rps', 'rockpaperscissors'],
    description: 'Rock paper scissors vs the bot',
    run: async (context) => {
        const { client, m, args, prefix } = context;
        const raw = String(args[0] || '').toLowerCase();
        const pick = PICKS[raw] ? raw : ALIASES[raw];
        const send = (lines, mentions) => {
            const content = { text: `╭─❏ 「 SUIT 」\n${lines.map(line => `│ ${line}`).join('\n')}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧` };
            if (mentions?.length) content.mentions = mentions;
            return client.sendMessage(m.chat, content);
        };
        if (!pick) {
            return send([
                '✊ Rock, ✋ paper, ✌️ scissors.',
                `Pick one: ${prefix}suit rock`
            ]);
        }
        const botPick = Object.keys(PICKS)[Math.floor(Math.random() * 3)];
        const identity = senderIdentity(m, context.participants || context.groupMetadata?.participants || []);
        const lines = [
            `${identity.label}: ${PICKS[pick].emoji} ${pick}`,
            `Toxic-MD: ${PICKS[botPick].emoji} ${botPick}`,
            ''
        ];
        if (pick === botPick) {
            lines.push('🤝 Draw. Run it again.');
            await client.sendMessage(m.chat, { react: { text: '🤝', key: m.reactKey } }).catch(() => {});
        } else if (PICKS[pick].beats === botPick) {
            lines.push(`🎉 ${identity.label} wins!`);
            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
        } else {
            lines.push('😏 Bot wins. Better luck next round.');
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
        }
        return send(lines, [identity.mentionJid].filter(Boolean));
    }
};
