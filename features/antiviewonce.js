import { handleViewOnce } from '@whiskeysockets/baileys';
import { getCachedSettings } from '../lib/settingsCache.js';
import { participantIdentity, enrichIdentity } from '../lib/targetResolver.js';

const registered = new WeakSet();

function isEnabled(val) {
    if (val === true || val === 1) return true;
    if (typeof val === 'string') { const v = val.toLowerCase(); return v === 'true' || v === '1' || v === 'on'; }
    return false;
}

export default async (client, m) => {
    try {
        if (!client?.ev || registered.has(client)) return;
        registered.add(client);

        client.viewOnceHandler = handleViewOnce(client, {
            onViewOnce: async (result) => {
                try {
                    const settings = await getCachedSettings();
                    if (!isEnabled(settings?.antiviewonce)) return;

                    const rawBot = client.user?.id || '';
                    const decodedBot = client.decodeJid ? client.decodeJid(rawBot) : rawBot;
                    const botJid = String(decodedBot || '').replace(/:\d+@/, '@');
                    if (!botJid) return;

                    const identity = participantIdentity({
                        id: result.sender || '',
                        lid: result.senderLid || result.participantLid || '',
                        phoneNumber: result.senderPn || result.participantPn || '',
                        username: result.senderUsername || result.username || ''
                    });
                    if (result.senderAlt) {
                        const alt = participantIdentity(result.senderAlt);
                        if (!identity.pn && alt.pn) identity.pn = alt.pn;
                        if (!identity.lid && alt.lid) identity.lid = alt.lid;
                    }
                    await enrichIdentity(client, identity, { probePn: false }).catch(() => identity);
                    const senderLabel = identity.username ? '@' + identity.username : (identity.pn ? '@' + identity.pn : '@user');
                    const chatType = (result.chatJid || '').endsWith('@g.us') ? 'Group 👥' : 'DM 💬';
                    const ts = new Date().toLocaleString('en-KE', { timeZone: 'Africa/Nairobi' });
                    const extra = (result.caption || '').trim();
                    const mentionJid = identity.mentionJid || result.sender || '';
                    const mentions = mentionJid ? [mentionJid] : [];
                    const caption = `╭─❏ 「 VIEW ONCE RETRIEVED」\n│ Sender: ${senderLabel}\n│ Chat: ${chatType}\n│ Time: ${ts}\n${extra ? '│ Caption: ' + extra + '\n' : ''}│ \n│ Saved before it could disappear.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

                    if (result.type === 'image') {
                        await client.sendMessage(botJid, { image: result.buffer, caption, mentions });
                    } else if (result.type === 'video' || result.type === 'ptv') {
                        await client.sendMessage(botJid, { video: result.buffer, caption, mentions });
                    } else {
                        const mime = result.mimetype || 'audio/ogg; codecs=opus';
                        await client.sendMessage(botJid, { audio: result.buffer, mimetype: mime, ptt: true });
                        await client.sendMessage(botJid, { text: caption, mentions });
                    }
                } catch (e) {
                    console.log('❌ [ANTIVIEWONCE]:', e?.message || e);
                }
            },
            onError: (error) => {
                console.log('⚠️ [ANTIVIEWONCE]', error?.message || error);
            }
        });
    } catch (e) {
        console.log('❌ [ANTIVIEWONCE]:', e?.message || e);
    }
};
