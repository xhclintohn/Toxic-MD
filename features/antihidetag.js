import { enforceAnti } from '../lib/antiGuard.js';

export default async (client, m) => {
    try {
        if (!m?.chat?.endsWith('@g.us') || m.key?.fromMe) return;
        const mentioned = m.mentionedJid || m.msg?.contextInfo?.mentionedJid || [];
        if (!Array.isArray(mentioned) || mentioned.length < 10) return;
        const meta = await client.groupMetadata(m.chat).catch(() => null);
        const total = meta?.participants?.length || 0;
        if (!total || mentioned.length < Math.ceil(total * 0.9)) return;
        const body = m.body || m.text || '';
        const visibleMentions = (body.match(/@/g) || []).length;
        if (visibleMentions >= mentioned.length) return;
        await enforceAnti(client, m, 'antihidetag', 'ANTIHIDETAG', 'hidden mass-tagging is not allowed here');
    } catch {}
};
