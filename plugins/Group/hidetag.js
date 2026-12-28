import middleware from '../../utils/botUtil/middleware.js';
import { participantIdentity } from '../../lib/targetResolver.js';

export default async (context) => {
    await middleware(context, async () => {
        const { client, m, participants, text } = context;
        await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });
        const mentions = [...new Set((participants || []).map(p => participantIdentity(p).mentionJid).filter(Boolean))];
        await client.sendMessage(m.chat, { text: text ? text : 'ᅠᅠᅠᅠ', mentions });
        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });
    });
};
