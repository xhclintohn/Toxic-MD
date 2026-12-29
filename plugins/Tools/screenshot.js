import { sendInteractive } from '../../lib/sendInteractive.js';
import { fetchBufferBounded } from '../../lib/elainaFallbacks.js';

export default async (context) => {
  const { client, m, text, botname } = context;
  await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
  const cap = `╭─❏ 「 SCREENSHOT」\n│ Screenshot by ${botname}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
  if (!text) {
    await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
    return sendInteractive(client, m, `╭─❏ 「 USAGE 」\n│ Provide a website link to screenshot.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
  }
  const url = /^https?:\/\//i.test(text.trim()) ? text.trim() : `https://${text.trim()}`;
  const attempts = [
    `https://image.thum.io/get/fullpage/${url}`,
    `https://image.thum.io/get/png/fullpage/viewportWidth/1200/${url}`
  ];
  let lastError = null;
  for (const image of attempts) {
    try {
      const shot = await fetchBufferBounded(image, { timeout: 15000, typePrefix: 'image/' });
      await client.sendMessage(m.chat, { image: shot.buffer, caption: cap });
      await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } }).catch(() => {});
      return;
    } catch (error) {
      lastError = error;
    }
  }
  console.error('screenshot error:', lastError?.message);
  await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
  return sendInteractive(client, m, `╭─❏ 「 ERROR 」\n│ Screenshot failed. Probably your garbage link.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
};
