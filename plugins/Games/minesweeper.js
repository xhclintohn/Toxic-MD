const SIZE = 8;
const BOMBS = 10;
const TIMEOUT = 10 * 60 * 1000;
const FOOTER = '> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧';
const games = new Map();

const box = (lines) => `╭─❏ 「 MINESWEEPER 」\n${lines.map(line => `│ ${line}`).join('\n')}\n╰───────────────\n${FOOTER}`;

function buildBoard() {
    const cells = Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => ({ bomb: false, count: 0, open: false, flag: false })));
    let placed = 0;
    while (placed < BOMBS) {
        const row = Math.floor(Math.random() * SIZE);
        const col = Math.floor(Math.random() * SIZE);
        if (!cells[row][col].bomb) {
            cells[row][col].bomb = true;
            placed++;
        }
    }
    for (let row = 0; row < SIZE; row++) {
        for (let col = 0; col < SIZE; col++) {
            if (cells[row][col].bomb) continue;
            let count = 0;
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    const r = row + dr;
                    const c = col + dc;
                    if (r >= 0 && r < SIZE && c >= 0 && c < SIZE && cells[r][c].bomb) count++;
                }
            }
            cells[row][col].count = count;
        }
    }
    return cells;
}

function render(game, reveal = false) {
    const numbers = ['⬜', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣'];
    const header = '　' + Array.from({ length: SIZE }, (_, i) => ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣'][i]).join('');
    const rows = game.cells.map((row, r) => {
        const cells = row.map(cell => {
            if (reveal && cell.bomb) return '💣';
            if (cell.flag && !cell.open) return '🚩';
            if (!cell.open) return '🟦';
            return numbers[cell.count];
        }).join('');
        return `${['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣'][r]}${cells}`;
    });
    return [header, ...rows];
}

function openCell(game, row, col) {
    const stack = [[row, col]];
    while (stack.length) {
        const [r, c] = stack.pop();
        const cell = game.cells[r][c];
        if (cell.open || cell.flag) continue;
        cell.open = true;
        if (cell.count === 0 && !cell.bomb) {
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    const nr = r + dr;
                    const nc = c + dc;
                    if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && !game.cells[nr][nc].open) stack.push([nr, nc]);
                }
            }
        }
    }
}

const isWon = (game) => game.cells.flat().every(cell => cell.bomb || cell.open);

function endGame(chat) {
    const game = games.get(chat);
    if (game?.timer) clearTimeout(game.timer);
    games.delete(chat);
    return game;
}

export default {
    name: 'minesweeper',
    aliases: ['msp', 'mines'],
    description: 'Play minesweeper',
    run: async (context) => {
        const { client, m, args, prefix } = context;
        const send = (lines) => client.sendMessage(m.chat, { text: box(lines) });
        const action = String(args[0] || '').toLowerCase();
        if (!action || action === 'help') {
            return send([
                `▶️ ${prefix}minesweeper start`,
                `🔓 ${prefix}minesweeper open <row> <col>`,
                `🚩 ${prefix}minesweeper flag <row> <col>`,
                `🏳️ ${prefix}minesweeper surrender`,
                '',
                `${SIZE}x${SIZE} board, ${BOMBS} bombs. Rows and columns are 1-${SIZE}.`
            ]);
        }
        if (action === 'start' || action === 'go') {
            endGame(m.chat);
            const game = { cells: buildBoard(), timer: null };
            game.timer = setTimeout(() => {
                if (games.get(m.chat) === game) games.delete(m.chat);
            }, TIMEOUT);
            if (typeof game.timer.unref === 'function') game.timer.unref();
            games.set(m.chat, game);
            return send([...render(game), '', `Open a cell: ${prefix}minesweeper open 1 1`]);
        }
        const game = games.get(m.chat);
        if (!game) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return send(['No game running.', `Start one: ${prefix}minesweeper start`]);
        }
        if (action === 'surrender' || action === 'stop' || action === 'end') {
            endGame(m.chat);
            return send(['🏳️ You gave up. Here were the bombs:', ...render(game, true)]);
        }
        if (action === 'open' || action === 'flag') {
            const row = parseInt(args[1], 10) - 1;
            const col = parseInt(args[2], 10) - 1;
            if (!(row >= 0 && row < SIZE && col >= 0 && col < SIZE)) {
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                return send([`Rows and columns are 1-${SIZE}.`, `Example: ${prefix}minesweeper open 2 5`]);
            }
            const cell = game.cells[row][col];
            if (action === 'flag') {
                if (!cell.open) cell.flag = !cell.flag;
                return send(render(game));
            }
            if (cell.flag) {
                return send(['🚩 That cell is flagged. Unflag it first.', ...render(game)]);
            }
            if (cell.bomb) {
                endGame(m.chat);
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                return send(['💥 Boom. You opened a bomb.', ...render(game, true)]);
            }
            openCell(game, row, col);
            if (isWon(game)) {
                endGame(m.chat);
                await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
                return send(['🎉 Board cleared. You win!', ...render(game, true)]);
            }
            return send(render(game));
        }
        return send([`Unknown move. Try ${prefix}minesweeper help`]);
    }
};
