import { getGroupSettings, getSudoUsers, resetWarn } from '../database/config.js';
import antiforeign from '../features/antiforeign.js';
import { resolveTargetJid } from '../lib/lidResolver.js';
import { participantIdentity, findParticipantIdentity, identityMatchesList, matchesIdentity, isAdminIdentity } from '../lib/targetResolver.js';

const DEVELOPER_NUMBER = "254114885159";
const DEVELOPER_USERNAME = "xhclinton";

const _num = (jid) => (jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');

const extractJid = (p) => {
    if (typeof p === 'string') return p;
    if (!p) return '';
    const phone = p.phoneNumber || p.phone_number || '';
    if (phone) return typeof phone === 'string' && phone.includes('@') ? phone : phone + '@s.whatsapp.net';
    return p.id || p.jid || '';
};

const normalizeJid = (p) => {
    const jid = extractJid(p);
    if (!jid) return '';
    if (jid.endsWith('@lid') && globalThis.resolvePhoneFromLid) {
        const phone = globalThis.resolvePhoneFromLid(jid);
        if (phone) return _num(phone) + '@s.whatsapp.net';
    }
    if (jid.endsWith('@lid')) return jid;
    return _num(jid) + '@s.whatsapp.net';
};

const identityOf = (p, participants) => {
    const base = participantIdentity(p);
    if (participants?.length && (base.pn || base.lid || base.username)) {
        const matched = findParticipantIdentity(participants, base);
        if (matched) {
            if (!matched.username && base.username) matched.username = base.username;
            return matched;
        }
    }
    return base;
};
const tagOf = (identity) => identity?.username || identity?.pn || 'user';
const isDeveloper = (p, participants) => {
    const identity = identityOf(p, participants);
    return identity.pn === DEVELOPER_NUMBER || identity.username === DEVELOPER_USERNAME;
};

function buildWelcomeCaption(template, userName, participantJid, groupName, desc) {
    if (!template || template.trim() === '') return null;
    return template
        .replace(/\{user\}/gi, `@${userName}`)
        .replace(/\{group\}/gi, groupName)
        .replace(/\{desc\}/gi, desc || '');
}

function buildGoodbyeCaption(template, userName, participantJid, groupName) {
    if (!template || template.trim() === '') return null;
    return template
        .replace(/\{user\}/gi, `@${userName}`)
        .replace(/\{group\}/gi, groupName);
}

const Events = async (client, event, pict) => {
    const botRaw = client.decodeJid ? client.decodeJid(client.user.id) : (client.user?.id || '');
    const botJid = normalizeJid(botRaw);
    const botIdentity = participantIdentity({ id: client.user?.id || botRaw, lid: client.user?.lid || '', username: client.user?.username || '' });

    let metadata = null;
    try {
        metadata = await client.groupMetadata(event.id);
    } catch (e) {
        console.log(`[EVENTS] groupMetadata fetch failed for ${event.id}:`, e.message);
    }
    if (!metadata) metadata = { subject: event.id, desc: '', participants: [], owner: '' };

    const participants = event.participants || [];
    const desc = metadata.desc || "Some boring group, I guess.";

    let groupSettings = {};
    try {
        groupSettings = await getGroupSettings(event.id);
    } catch (e) {
        console.log(`[EVENTS] getGroupSettings failed for ${event.id}:`, e.message);
    }

    const welcomeEnabled = groupSettings?.welcome === true || groupSettings?.welcome === 1;
    const goodbyeEnabled = groupSettings?.goodbye === true || groupSettings?.goodbye === 1;
    const antidemote = groupSettings?.antidemote === true || groupSettings?.antidemote === 1;
    const antipromote = groupSettings?.antipromote === true || groupSettings?.antipromote === 1;
    const customWelcome = groupSettings?.custom_welcome || '';
    const customGoodbye = groupSettings?.custom_goodbye || '';
    const welcomeImage = groupSettings?.welcome_image || '';
    const welcomeUsePp = groupSettings?.welcome_use_pp === true || groupSettings?.welcome_use_pp === 1;


    let sudoUsers = [];
    try { sudoUsers = await getSudoUsers(); } catch {}
    if (!Array.isArray(sudoUsers)) sudoUsers = [];
    const ownerIdentity = participantIdentity({ id: metadata.owner || '', lid: metadata.ownerLid || '', phoneNumber: metadata.ownerPn || '' });

    const isProtected = (p) => {
        if (!p) return false;
        const identity = identityOf(p, metadata.participants || []);
        return identity.pn === DEVELOPER_NUMBER || identity.username === DEVELOPER_USERNAME
            || identityMatchesList(sudoUsers, identity)
            || matchesIdentity(identity, botIdentity)
            || matchesIdentity(identity, ownerIdentity);
    };

    const needsDp = (welcomeEnabled && welcomeUsePp && !welcomeImage) || goodbyeEnabled;
    const dpUrls = needsDp
        ? await Promise.all(
            participants.map(async (p) => {
                const jid = extractJid(p);
                try {
                    return await Promise.race([
                        client.profilePictureUrl(jid, "image"),
                        new Promise((resolve) => setTimeout(() => resolve(null), 2000))
                    ]);
                } catch { return pict || null; }
            })
        )
        : participants.map(() => null);

    if (event.action === "add") {
        for (const p of participants) {
            const identity = identityOf(p, metadata.participants || []);
            if (!identity.pn) continue;
            const enriched = { id: identity.participantJid || extractJid(p), lid: identity.lidJid || '', phoneNumber: identity.pn, username: identity.username || '' };
            try { await antiforeign(client, { ...event, participants: [enriched] }); } catch (e) {
                console.log('[EVENTS] antiforeign error:', e.message);
            }
        }
        for (const p of participants) {
            if (isDeveloper(p, metadata.participants || [])) {
                try {
                    const freshMeta = await client.groupMetadata(event.id);
                    const botIsAdmin = isAdminIdentity(freshMeta.participants || [], botIdentity);
                    if (botIsAdmin) {
                        const devIdentity = identityOf(p, freshMeta.participants || []);
                        const devJid = devIdentity.participantJid || devIdentity.mentionJid || resolveTargetJid(extractJid(p), freshMeta.participants) || normalizeJid(p);
                        if (!devJid) continue;
                        await client.groupParticipantsUpdate(event.id, [devJid], "promote");
                        await client.sendMessage(event.id, {
                            text: `╭─❏ 「 AUTO-PROMOTED」
│ 👑 The developer has joined.\n│ Auto-promoted to admin.\n╰───────────────\n> ©𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                            mentions: [devJid]
                        });
                    }
                } catch (e) {}
            }
        }
    }

    if (welcomeEnabled && event.action === "add") {
        for (let i = 0; i < participants.length; i++) {
            const p = participants[i];
            const identity = identityOf(p, metadata.participants || []);
            if (!identity.pn && !identity.lid && !identity.username) continue;
            const participantJid = identity.mentionJid || extractJid(p);
            const userName = tagOf(identity);
            const dpUrl = dpUrls[i];

            const customCaption = buildWelcomeCaption(customWelcome, userName, participantJid, metadata.subject, desc);
            const caption = customCaption ||
`╭─❏ 「 WELCOME」
│ 😈 *Yo, @${userName}, welcome to the chaos!*
│ 
│ 🤖 *Bot*: 𝐓𝐨𝐱𝐢𝐜-𝐌𝐃
│ 🦁 *Group*: ${metadata.subject}
│ 📜 *Desc*: ${desc}
│ 
│ 😼 *Try not to get roasted too hard, newbie!*
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;

            let imageSource = null;
            if (welcomeImage) {
                imageSource = welcomeImage;
            } else if (welcomeUsePp && dpUrl) {
                imageSource = dpUrl;
            }

            try {
                if (imageSource) {
                    await client.sendMessage(event.id, { image: { url: imageSource }, caption, mentions: [participantJid] });
                } else {
                    await client.sendMessage(event.id, { text: caption, mentions: [participantJid] });
                }
            } catch (e) {
                console.log('[EVENTS] Welcome image send failed, retrying text:', e.message);
                try { await client.sendMessage(event.id, { text: caption, mentions: [participantJid] }); } catch (e2) {
                    console.log('[EVENTS] Welcome text send also failed:', e2.message);
                }
            }
        }
    }

    if (event.action === "remove") {
        for (const p of participants) {
            const identity = identityOf(p, metadata.participants || []);
            const keys = [...new Set([identity.storeKey, identity.pn, identity.lid ? 'lid:' + identity.lid : '', identity.username ? '@' + identity.username : '', normalizeJid(p)].filter(Boolean))];
            for (const k of keys) {
                try { await resetWarn(event.id, k); } catch {}
            }
        }
    }

    if (goodbyeEnabled && event.action === "remove") {
        for (let i = 0; i < participants.length; i++) {
            const p = participants[i];
            const identity = identityOf(p, metadata.participants || []);
            if (!identity.pn && !identity.lid && !identity.username) continue;
            const participantJid = identity.mentionJid || extractJid(p);
            const userName = tagOf(identity);
            const dpUrl = dpUrls[i];

            const customCaption = buildGoodbyeCaption(customGoodbye, userName, participantJid, metadata.subject);
            const caption = customCaption ||
`╭─❏ 「 GOODBYE」
│ 😎 *Later, @${userName}! Couldn't handle the heat?*
│ 
│ 🤖 *Bot*: 𝐓𝐨𝐱𝐢𝐜-𝐌𝐃
│ 🦁 *Group*: ${metadata.subject}
│ 
│ 😜 *Don't cry, we'll survive without ya!*
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;
            try {
                if (dpUrl) {
                    await client.sendMessage(event.id, { image: { url: dpUrl }, caption, mentions: [participantJid] });
                } else {
                    await client.sendMessage(event.id, { text: caption, mentions: [participantJid] });
                }
            } catch (e) {
                console.log('[EVENTS] Goodbye image send failed, retrying text:', e.message);
                try { await client.sendMessage(event.id, { text: caption, mentions: [participantJid] }); } catch (e2) {
                    console.log('[EVENTS] Goodbye text send also failed:', e2.message);
                }
            }
        }
    }

    if (event.action === "demote" && antidemote) {
        try {
            const participantObj = participants[0];
            if (!participantObj) return;
            const participantIdn = identityOf(participantObj, metadata.participants || []);
            if (!participantIdn.pn && !participantIdn.lid && !participantIdn.username) return;
            const nParticipant = participantIdn.participantJid || participantIdn.mentionJid || resolveTargetJid(extractJid(participantObj), metadata.participants) || normalizeJid(participantObj);
            const participantDisplay = tagOf(participantIdn);

            const authorJidRaw = event.author || '';
            const authorIdentity = authorJidRaw ? identityOf({ id: authorJidRaw, lid: event.authorLid || '', phoneNumber: event.authorPn || '', username: event.authorUsername || '' }, metadata.participants || []) : null;
            const nAuthor = authorIdentity
                ? (authorIdentity.participantJid || authorIdentity.mentionJid || resolveTargetJid(authorJidRaw, metadata.participants) || normalizeJid(authorJidRaw))
                : null;
            const authorDisplay = authorIdentity ? tagOf(authorIdentity) : '';


            if (isProtected(participantObj)) {
                try { await client.groupParticipantsUpdate(event.id, [nParticipant], "promote"); } catch {}
                await client.sendMessage(event.id, {
                    text:
`╭─❏ 「 ANTIDEMOTE」
│ 🛡️ *@${participantDisplay} cannot be demoted.*
│ Protected user — re-promoted automatically.
│ 
│ 🤖 *Bot*: 𝐓𝐨𝐱𝐢𝐜-𝐌𝐃
│ 🦁 *Group*: ${metadata.subject}
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                    mentions: [nParticipant].filter(Boolean)
                });
                return;
            }

            if (authorIdentity && (authorIdentity.pn === DEVELOPER_NUMBER || authorIdentity.username === DEVELOPER_USERNAME || identityMatchesList(sudoUsers, authorIdentity) || matchesIdentity(authorIdentity, botIdentity) || matchesIdentity(authorIdentity, ownerIdentity))) return;

            if (nAuthor) await client.groupParticipantsUpdate(event.id, [nAuthor], "demote").catch(() => {});
            await client.groupParticipantsUpdate(event.id, [nParticipant], "promote").catch(() => {});
            await client.sendMessage(event.id, {
                text:
`╭─❏ 「 ANTIDEMOTE」
│ 😏 *Nice try, @${authorDisplay}! Demoted for messing with @${participantDisplay}!*
│ 
│ 🤖 *Bot*: 𝐓𝐨𝐱𝐢𝐜-𝐌𝐃
│ 🦁 *Group*: ${metadata.subject}
│ 📜 *Rule*: Antidemote is on. Only the big dogs can demote!
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                mentions: [nAuthor, nParticipant].filter(Boolean)
            });
        } catch (e) {
            console.log('[EVENTS] Antidemote error:', e.message);
        }
    } else if (event.action === "promote" && antipromote) {
        try {
            const participantObj = participants[0];
            if (!participantObj) return;
            const participantIdn = identityOf(participantObj, metadata.participants || []);
            if (!participantIdn.pn && !participantIdn.lid && !participantIdn.username) return;
            const nParticipant = participantIdn.participantJid || participantIdn.mentionJid || resolveTargetJid(extractJid(participantObj), metadata.participants) || normalizeJid(participantObj);
            const participantDisplay = tagOf(participantIdn);

            const authorJidRaw = event.author || '';
            const authorIdentity = authorJidRaw ? identityOf({ id: authorJidRaw, lid: event.authorLid || '', phoneNumber: event.authorPn || '', username: event.authorUsername || '' }, metadata.participants || []) : null;
            const nAuthor = authorIdentity
                ? (authorIdentity.participantJid || authorIdentity.mentionJid || resolveTargetJid(authorJidRaw, metadata.participants) || normalizeJid(authorJidRaw))
                : null;
            const authorDisplay = authorIdentity ? tagOf(authorIdentity) : '';


            if (authorIdentity && (authorIdentity.pn === DEVELOPER_NUMBER || authorIdentity.username === DEVELOPER_USERNAME || identityMatchesList(sudoUsers, authorIdentity) || matchesIdentity(authorIdentity, botIdentity) || matchesIdentity(authorIdentity, ownerIdentity))) return;

            if (isProtected(participantObj)) {
                await client.sendMessage(event.id, {
                    text:
`╭─❏ 「 PROMOTION」
│ 😎 *Big dog @${participantDisplay} just leveled up!*
│ 
│ 🤖 *Bot*: 𝐓𝐨𝐱𝐢𝐜-𝐌𝐃
│ 🦁 *Group*: ${metadata.subject}
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                    mentions: [nParticipant].filter(Boolean)
                });
                return;
            }

            const toDemote = [nParticipant];
            if (nAuthor) toDemote.push(nAuthor);
            await client.groupParticipantsUpdate(event.id, toDemote, "demote").catch(() => {});
            await client.sendMessage(event.id, {
                text:
`╭─❏ 「 ANTIPROMOTE」
│ 😆 *Oof, @${authorDisplay}! Demoted for trying to boost @${participantDisplay}!*
│ 
│ 🤖 *Bot*: 𝐓𝐨𝐱𝐢𝐜-𝐌𝐃
│ 🦁 *Group*: ${metadata.subject}
│ 📜 *Rule*: Antipromote is on. Only the elite can promote!
╰───────────────
> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`,
                mentions: [nAuthor, nParticipant].filter(Boolean)
            });
        } catch (e) {
            console.log('[EVENTS] Antipromote error:', e.message);
        }
    }
};

export default Events;
