import { getSudoUsers } from '../../database/config.js';
import { sendInteractive } from '../../lib/sendInteractive.js';
const displayEntry = (entry) => {
    const raw = String(entry || '').trim();
    if (!raw) return raw;
    if (raw.startsWith('@')) return raw;
    if (raw.startsWith('lid:')) return raw.slice(4) + '@lid';
    if (raw.endsWith('@lid') || raw.endsWith('@hosted.lid')) return raw.split(':')[0];
    const digits = raw.split('@')[0].split(':')[0].replace(/\D/g, '');
    if (digits && /^\+?[\d\s\-()]+$/.test(raw.replace(/@(s\.whatsapp\.net|hosted|c\.us)$/, ''))) return '+' + digits;
    return '@' + raw.replace(/^@/, '');
};


export default {
    name: 'checksudo',
    aliases: ['listsudo', 'sudolist', 'sudos', 'listsudos', 'sudousers', 'getsudo'],
    description: 'List all sudo users',
    run: async (context) => {
        const { client, m } = context;
        await client.sendMessage(m.chat, { react: { text: '⏳', key: m.reactKey } });

        const sudoUsers = await getSudoUsers();

        if (!sudoUsers || sudoUsers.length === 0) {
            await client.sendMessage(m.chat, { react: { text: '❌', key: m.reactKey } }).catch(() => {});
            return sendInteractive(client, m, "╭─❏ 「 SUDO USERS」\n│ No Sudo Users found. You're all alone.\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧");
        }

        await client.sendMessage(m.chat, { react: { text: '✅', key: m.reactKey } });

        const rows = [
            {
                items: ["No", "Sudo Users"],
                isHeading: true
            },
            ...sudoUsers.map((jid, index) => ({
                items: [(index + 1).toString(), displayEntry(jid)]
            }))
        ];

        const content = {
            messageContextInfo: {
                threadId: [],
                deviceListMetadata: {
                    senderKeyIndexes: [],
                    recipientKeyIndexes: []
                },
                deviceListMetadataVersion: 2,
                botMetadata: {
                    pluginMetadata: {},
                    richResponseSourcesMetadata: {
                        sources: []
                    }
                }
            },
            botForwardedMessage: {
                message: {
                    richResponseMessage: {
                        submessages: [
                            {
                                messageType: 4,
                                tableMetadata: {
                                    rows: rows,
                                    title: "Sudo Users"
                                }
                            }
                        ],
                        messageType: 1,
                        unifiedResponse: {
                            data: "response/sudousers//typenameGenAIMarkdownTextUXPrimitive//typenameGenAISingleLayoutViewMode"
                        },
                        contextInfo: {
                            mentionedJid: [],
                            groupMentions: [],
                            statusAttributions: [],
                            forwardingScore: 1,
                            isForwarded: true,
                            forwardedAiBotMessageInfo: {
                                botJid: "867051314767696@bot"
                            },
                            forwardOrigin: 4
                        }
                    }
                }
            }
        };
        const relayOption = {};
        client.relayMessage(m.chat, content, relayOption);
    }
};
