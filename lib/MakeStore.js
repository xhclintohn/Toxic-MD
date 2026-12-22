const MAX_CONTACTS = 2000;
const TRIM_TO     = 1200;
const MAX_MSGS_PER_CHAT = 100;
const MAX_CHATS = 100;
const MAX_MAP_ENTRIES   = (typeof global !== "undefined" && global.MESSAGE_CACHE_LIMIT) ? global.MESSAGE_CACHE_LIMIT : 5000;
let messageInserts = 0;

const makeStore = () => {
    const contacts   = {}
    const chats      = Object.create(null)
    const messageMap = Object.create(null)

    function trimContacts() {
        const keys = Object.keys(contacts);
        if (keys.length > MAX_CONTACTS) {
            const excess = keys.slice(0, keys.length - TRIM_TO);
            for (const k of excess) delete contacts[k];
        }
    }

    function trimMessageMap() {
        messageInserts++;
        if (messageInserts % 1000 !== 0) return;
        const keys = Object.keys(messageMap);
        if (keys.length > MAX_MAP_ENTRIES) {
            const excess = keys.slice(0, keys.length - Math.floor(MAX_MAP_ENTRIES * 0.6));
            for (const k of excess) delete messageMap[k];
        }
    }

    function touchChat(jid) {
        if (!chats[jid]) {
            chats[jid] = [];
            const keys = Object.keys(chats);
            if (keys.length > MAX_CHATS) {
                for (const k of keys.slice(0, keys.length - MAX_CHATS)) delete chats[k];
            }
            return;
        }
        const existing = chats[jid];
        delete chats[jid];
        chats[jid] = existing;
    }

    function slimMessage(m) {
        try {
            const msg = m && m.message;
            if (msg && typeof msg === 'object') {
                for (const key of Object.keys(msg)) {
                    const part = msg[key];
                    if (part && typeof part === 'object') {
                        if (part.jpegThumbnail) delete part.jpegThumbnail;
                        if (part.thumbnail) delete part.thumbnail;
                    }
                }
            }
        } catch {}
        return m;
    }

    function prune() {
        const chatKeys = Object.keys(chats);
        if (chatKeys.length > MAX_CHATS) {
            for (const k of chatKeys.slice(0, chatKeys.length - MAX_CHATS)) delete chats[k];
        }
        for (const jid of Object.keys(chats)) {
            if (chats[jid].length > MAX_MSGS_PER_CHAT) chats[jid] = chats[jid].slice(-MAX_MSGS_PER_CHAT);
        }
        const mapKeys = Object.keys(messageMap);
        if (mapKeys.length > MAX_MAP_ENTRIES) {
            for (const k of mapKeys.slice(0, mapKeys.length - Math.floor(MAX_MAP_ENTRIES * 0.6))) delete messageMap[k];
        }
        trimContacts();
    }

    const bind = (ev) => {
        ev.on('messaging-history.set', ({ contacts: newContacts, messages: newMessages }) => {
            for (const contact of (newContacts || [])) {
                contacts[contact.id] = { ...(contacts[contact.id] || {}), ...contact }
            }
            trimContacts();

            if (Array.isArray(newMessages)) {
                for (const m of newMessages) {
                    if (!m?.key?.remoteJid || !m?.key?.id) continue;
                    const jid = m.key.remoteJid;
                    touchChat(jid);
                    chats[jid].push(slimMessage(m));
                    if (chats[jid].length > MAX_MSGS_PER_CHAT) {
                        chats[jid] = chats[jid].slice(-MAX_MSGS_PER_CHAT);
                    }
                    messageMap[m.key.id] = { normalizedJid: jid };
                    trimMessageMap();
                }
            }
        })

        ev.on('contacts.upsert', (newContacts) => {
            for (const contact of newContacts) {
                contacts[contact.id] = { ...(contacts[contact.id] || {}), ...contact }
            }
            trimContacts();
        })

        ev.on('contacts.update', (updates) => {
            for (const update of updates) {
                if (contacts[update.id]) {
                    Object.assign(contacts[update.id], update)
                } else {
                    contacts[update.id] = update
                }
            }
        })

        ev.on('messages.upsert', ({ messages }) => {
            for (const m of (messages || [])) {
                if (!m?.key?.remoteJid || !m?.key?.id) continue;
                const jid = m.key.remoteJid;
                touchChat(jid);
                chats[jid].push(slimMessage(m));
                if (chats[jid].length > MAX_MSGS_PER_CHAT) {
                    chats[jid] = chats[jid].slice(-MAX_MSGS_PER_CHAT);
                }
                messageMap[m.key.id] = { normalizedJid: jid };
                trimMessageMap();
            }
        })
    }

    const loadMessage = (jid, id) => {
        if (!jid || !id) return null
        const msgs = chats[jid]
        if (Array.isArray(msgs)) {
            const found = msgs.find(m => m?.key?.id === id)
            if (found) return found
        }
        const mapped = messageMap[id]
        if (mapped) {
            const mappedMsgs = chats[mapped.normalizedJid]
            if (Array.isArray(mappedMsgs)) {
                return mappedMsgs.find(m => m?.key?.id === id) || null
            }
        }
        return null
    }

    const getMessage = async (key) => {
        const msg = loadMessage(key.remoteJid, key.id)
        return msg?.message || undefined
    }

    const writeToFile = () => {}

    return {
        bind,
        contacts,
        chats,
        messageMap,
        loadMessage,
        getMessage,
        prune,
        writeToFile }
}

export { makeStore }
