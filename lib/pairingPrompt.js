import readline from 'readline';
import chalk from 'chalk';

let lastNumber = '';

const cleanNumber = (input) => String(input || '').replace(/\D/g, '');

const isValidNumber = (digits) => {
    if (!digits || digits.length < 8 || digits.length > 15) return false;
    if (/^(\d)\1+$/.test(digits)) return false;
    return true;
};

const ask = (question) => new Promise((resolve) => {
    let rl;
    try {
        rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: false });
    } catch (e) {
        resolve('');
        return;
    }
    let done = false;
    const finish = (answer) => {
        if (done) return;
        done = true;
        try { rl.close(); } catch (e) {}
        resolve(answer || '');
    };
    rl.on('error', () => finish(''));
    try {
        rl.question(question, (answer) => finish(answer));
    } catch (e) {
        finish('');
    }
});

const promptNumber = async () => {
    console.log(chalk.green('╭─❏ 「 TOXIC-MD PAIRING 」'));
    console.log(chalk.white('│ This bot is not linked to WhatsApp yet.'));
    console.log(chalk.white('│ Type your phone number and I will get a pairing code for it.'));
    console.log(chalk.white('│ Use your full number with country code, like 254712345678.'));
    if (lastNumber) console.log(chalk.cyan(`│ Last number was ${lastNumber} - just press Enter to use it again.`));
    console.log(chalk.green('╰───────────────'));
    for (let attempt = 0; attempt < 3; attempt++) {
        const answer = await ask(chalk.yellow('> Your number: '));
        const digits = cleanNumber(answer);
        if (!digits && lastNumber) return lastNumber;
        if (isValidNumber(digits)) {
            lastNumber = digits;
            return digits;
        }
        console.log(chalk.red('│ That number does not look right. Try again, digits only, with country code.'));
    }
    return '';
};

const showCode = (code, number) => {
    const pretty = String(code || '').replace(/(.{4})(?=.)/g, '$1 ');
    console.clear();
    console.log(chalk.green('╭─❏ 「 YOUR PAIRING CODE 」'));
    console.log(chalk.white(`│ Number: ${number}`));
    console.log(chalk.white('│'));
    console.log(chalk.bold.cyan(`│   ${pretty}`));
    console.log(chalk.white('│'));
    console.log(chalk.white('│ On your phone, open WhatsApp, go to Linked devices,'));
    console.log(chalk.white('│ tap Link a device, then "Link with phone number instead",'));
    console.log(chalk.white('│ and type this code in.'));
    console.log(chalk.white('│ I will wait here until you do. Take your time.'));
    console.log(chalk.green('╰───────────────'));
};

const waitForSocketOpen = async (client, timeoutMs = 15000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        if (client?.ws?.isOpen) return true;
        await new Promise((r) => setTimeout(r, 500));
    }
    return !!client?.ws?.isOpen;
};

export const requestPairingWithPrompt = async (client, opts = {}) => {
    const devNumber = opts.devNumber || '';
    let number = '';
    if (process.env.PAIRING_NUMBER) {
        number = cleanNumber(process.env.PAIRING_NUMBER);
    }
    if (!number && process.stdin.isTTY) {
        number = await promptNumber().catch(() => '');
    }
    if (!number && devNumber) {
        number = devNumber;
    }
    if (!number) throw new Error('No phone number given for pairing.');
    await waitForSocketOpen(client);
    let lastErr = null;
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const code = await client.requestPairingCode(number);
            if (!code) throw new Error('Empty pairing code.');
            showCode(code, number);
            return { number, code };
        } catch (e) {
            lastErr = e;
            console.log(chalk.red(`│ Could not get a pairing code (${e?.message || e}).`));
            if (attempt < 2 && process.stdin.isTTY) {
                number = await promptNumber().catch(() => '');
                if (!number) break;
                await waitForSocketOpen(client);
            }
        }
    }
    throw lastErr || new Error('Pairing code request failed.');
};

export { cleanNumber, isValidNumber };
