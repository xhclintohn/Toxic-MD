import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function readVersion(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8')).version || 'unknown';
  } catch {
    return 'unknown';
  }
}

export default {
  name: 'version',
  aliases: ['versi'],
  description: 'Shows the Toxic-MD and Baileys versions running on this server.',
  run: async (context) => {
    const { client, m } = context;
    const toxic = readVersion(join(root, 'package.json'));
    const baileys = readVersion(join(root, 'node_modules', '@whiskeysockets', 'baileys', 'package.json'));
    const text = `╭─❏ 「 VERSION 」\n│ Toxic-MD: ${toxic}\n│ Baileys: ${baileys}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
    return client.sendMessage(m.chat, { text });
  }
};
