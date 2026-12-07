import axios from 'axios';
import { promises as fs } from 'fs';
import path from 'path';
import { sendInteractive } from '../../lib/sendInteractive.js';

export default {
    name: 'iqc',
    aliases: ['iphonechat', 'fakechat', 'chatmock'],
    description: 'Generates a fake iPhone chat screenshot',
    run: async (context) => {
        const { client, m, prefix } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

        let text = m.body.replace(new RegExp(`^${prefix}(iqc|iphonechat|fakechat|chatmock)\\s*`, 'i'), '').trim();
        const invoked = (m.body.trim().split(/\s+/)[0] || '').replace(prefix, '').toLowerCase() || 'iqc';

        if (!text) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });
            return sendInteractive(client, m, `╭─❏ 「 IQC」
│ Please add some text, @${m.sender.split('@')[0]}!
│ Example: ${prefix}${invoked} Hello Clinton
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`, { mentions: [m.sender] });
        }

        try {
            await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

            const currentTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const apiUrl = `https://api.deline.web.id/maker/iqc?text=${encodeURIComponent(text)}&chatTime=${encodeURIComponent(currentTime)}&statusBarTime=${encodeURIComponent(currentTime)}`;
            
            const imageResponse = await axios.get(apiUrl, {
                responseType: 'arraybuffer',
                headers: {
                    'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
                    'Accept': 'image/webp,image/png,image/*,*/*',
                    'Referer': 'https://api.deline.web.id/'
                }
            });

            if (!imageResponse.data || imageResponse.data.length < 1000) {
                throw new Error('API returned empty image');
            }

            await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });

            await client.sendMessage(m.chat, {
                image: imageResponse.data,
                caption: `╭─❏ 「 IPHONE CHAT」
│ There's your fake chat screenshot.\n│ Now you can pretend someone actually\n│ talks to you.\n│ \n│ Text: "${text}"\n│ Time: ${currentTime}\n│ \n│ _Don't use this to catfish people,\n│ you weirdo._\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`
            });

        } catch (error) {
            console.error('IQC command error:', error);

            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } });

            let errorMessage = 'Your fake chat failed. Please try again.';

            if (error.message.includes('status')) {
                errorMessage = 'The API failed. Please try again.';
            } else if (error.message.includes('Network')) {
                errorMessage = 'Please check your internet connection and try again.';
            } else if (error.message.includes('empty')) {
                errorMessage = 'The API returned an empty image. Please try again.';
            } else {
                errorMessage = 'Failed to process. Try again later.';
            }

            await sendInteractive(client, m, `╭─❏ 「 FAILED」
│ iPhone chat generation failed.\n│ ${errorMessage}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`);
        }
    }
};