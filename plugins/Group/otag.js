import { randomBytes } from 'crypto';
import middleware from '../../utils/botUtil/middleware.js';

const lastRun = new Map();

export default {
    name: 'otag',
    aliases: ['ptag'],
    description: 'Tag everyone with their own mention.',
    run: async (context) => {
        await middleware(context, async () => {
            const { client, m, text } = context;
            const wait = 10000 - (Date.now() - (lastRun.get(m.chat) || 0));
            if (wait > 0) {
                return client.sendMessage(m.chat, {
                    text: `╭─❏ 「 OTAG」\n│ Wait ${Math.ceil(wait / 1000)}s, then try again.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`
                });
            }
            lastRun.set(m.chat, Date.now());
            await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } }).catch(() => {});
            try {
                const meta = context.groupMetadata?.participants ? context.groupMetadata : await client.groupMetadata(m.chat);
                const mode = meta.addressingMode || 'lid';
                const uid = (j) => String(j || '').split(':')[0].split('@')[0];
                const mePn = uid(client.user.id);
                const meLid = client.user.lid ? uid(client.user.lid) : null;
                const meIds = [mePn, meLid].filter(Boolean);
                const others = meta.participants.filter((p) => ![p.id, p.lid, p.phoneNumber].filter(Boolean).some((j) => meIds.includes(uid(j))));
                const targetOf = (p) => mode === 'lid' ? (p.lid || p.id) : (p.phoneNumber || p.id);
                const meForGroup = mode === 'lid' && meLid ? meLid + '@lid' : mePn + '@s.whatsapp.net';
                const allDevs = (await client.getUSyncDevices([...others.map(targetOf), meForGroup], true, false)).map((d) => d.jid).filter((j) => j !== client.user.id && j !== client.user.lid);
                const msgId = '3EB0' + randomBytes(18).toString('hex').toUpperCase();
                const chunks = [];
                for (let i = 0; i < others.length; i += 12) chunks.push(others.slice(i, i + 12));
                let sent = 0;
                for (let ci = 0; ci < chunks.length; ci++) {
                    const nodes = [];
                    let ident = false;
                    const chunkDevs = [];
                    for (const p of chunks[ci]) {
                        const users = [p.id, p.lid, p.phoneNumber].filter(Boolean).map(uid);
                        chunkDevs.push(...allDevs.filter((j) => users.includes(uid(j))));
                    }
                    try { await client.assertSessions(chunkDevs); } catch {}
                    for (const p of chunks[ci]) {
                        const users = [p.id, p.lid, p.phoneNumber].filter(Boolean).map(uid);
                        const devs = allDevs.filter((j) => users.includes(uid(j)));
                        if (!devs.length) continue;
                        const tj = targetOf(p);
                        const body = text ? text : `This should show your own mention^^ Hii @${uid(tj)}`;
                        try {
                            const r = await client.createParticipantNodes(devs, {
                                extendedTextMessage: {
                                    text: `╭─❏ 「 OTAG」\n│ ${body}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                                    contextInfo: { mentionedJid: [tj] }
                                }
                            });
                            nodes.push(...r.nodes);
                            ident = ident || r.shouldIncludeDeviceIdentity;
                        } catch {}
                    }
                    if (ci === 0) {
                        const meDevs = allDevs.filter((j) => meIds.includes(uid(j)));
                        if (meDevs.length) {
                            try {
                                await client.assertSessions(meDevs);
                                const rm = await client.createParticipantNodes(meDevs, {
                                    deviceSentMessage: {
                                        destinationJid: m.chat,
                                        message: {
                                            extendedTextMessage: {
                                                text: `╭─❏ 「 OTAG」\n│ This should show your own mention^^ Hii @viewer\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`
                                            }
                                        }
                                    }
                                });
                                nodes.push(...rm.nodes);
                                ident = ident || rm.shouldIncludeDeviceIdentity;
                            } catch {}
                        }
                    }
                    if (!nodes.length) continue;
                    const content = [
                        { tag: 'enc', attrs: { v: '2', type: 'skmsg' } },
                        { tag: 'participants', attrs: {}, content: nodes }
                    ];
                    if (ident) {
                        try {
                            const { encodeSignedDeviceIdentity } = await import('@whiskeysockets/baileys');
                            if (encodeSignedDeviceIdentity) {
                                content.push({ tag: 'device-identity', attrs: {}, content: encodeSignedDeviceIdentity(client.authState.creds.account, true) });
                            }
                        } catch {}
                    }
                    await client.sendNode({
                        tag: 'message',
                        attrs: { id: msgId, to: m.chat, type: 'text', addressing_mode: mode },
                        content
                    });
                    sent++;
                    if (ci < chunks.length - 1) await new Promise((r) => setTimeout(r, 1500));
                }
                await client.sendMessage(m.chat, { react: { text: sent ? '✅' : '❌', key: m.reactKey } }).catch(() => {});
                if (!sent) {
                    return client.sendMessage(m.chat, {
                        text: `╭─❏ 「 OTAG」\n│ Failed. Try again.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`
                    });
                }
            } catch (e) {
                console.error('Otag Error:', e);
                await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
                return client.sendMessage(m.chat, {
                    text: `╭─❏ 「 OTAG」\n│ Failed. Try again.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`
                });
            }
        });
    }
};
