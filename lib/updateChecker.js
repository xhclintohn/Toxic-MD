import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = 'xhclintohn/Toxic-MD';
const STATE_KEY = 'update_alert';
const notifiedFile = path.join(__dirname, '..', 'data', 'updateNotified.json');
const testFlagFile = path.join(__dirname, '..', 'data', 'testUpdateAlert.json');

function readCurrentVersion() {
    try {
        const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
        return String(pkg.version || '0.0.0');
    } catch {
        return '0.0.0';
    }
}

function todayEAT() {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Nairobi' });
}

function getBotJid(client) {
    const rawBot = client.user?.id || '';
    const decodedBot = client.decodeJid ? client.decodeJid(rawBot) : rawBot;
    if (!decodedBot) return '';
    return decodedBot.includes(':') ? decodedBot.split(':')[0] + '@s.whatsapp.net' : decodedBot;
}

function buildUpdateMessage(info) {
    const notes = info.notes ? `\n│ \n│ What's new:\n│ ${info.notes.slice(0, 1200).replace(/\n/g, '\n│ ')}` : '';
    const steps = updateSteps().map((s, i) => `│ ${i + 1}. ${s}`).join('\n');
    return (
        `╭─❏ 「 UPDATE AVAILABLE 」\n` +
        `│ A new Toxic-MD version is out: *${info.latest}*\n` +
        `│ You are on *${info.current}*.${notes}\n` +
        `│ \n` +
        `│ How to update:\n${steps}\n` +
        `│ \n` +
        `│ Release page: ${info.url}\n` +
        `╰───────────────\n` +
        `> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`
    );
}

function bumpPatch(version) {
    const parts = String(version || '0.0.0').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
    while (parts.length < 3) parts.push(0);
    parts[2] += 1;
    return parts.join('.');
}

function defaultState() {
    return {
        currentVersion: '',
        latestVersion: '',
        isLatestVersion: true,
        lastNotifiedVersion: null,
        lastNotifiedDate: null,
        lastCheckedAt: null,
        testArmed: false,
        testSentAt: null
    };
}

async function loadDb() {
    try {
        return await import('../database/config.js');
    } catch {
        return null;
    }
}

export async function getUpdateState() {
    try {
        const db = await loadDb();
        if (!db) return null;
        const settings = await db.getSettings();
        const raw = settings?.[STATE_KEY];
        if (!raw) return defaultState();
        const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return { ...defaultState(), ...obj };
    } catch {
        return null;
    }
}

async function saveUpdateState(state) {
    try {
        const db = await loadDb();
        if (!db) return false;
        await db.updateSetting(STATE_KEY, state);
        return true;
    } catch {
        return false;
    }
}

export async function armTestUpdateAlert() {
    const state = (await getUpdateState()) || defaultState();
    state.testArmed = true;
    await saveUpdateState(state);
    return state;
}

export function compareVersions(a, b) {
    const pa = String(a || '0').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
    const pb = String(b || '0').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const d = (pa[i] || 0) - (pb[i] || 0);
        if (d) return d;
    }
    return 0;
}

export async function checkForUpdate() {
    const current = readCurrentVersion();
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
        headers: { 'User-Agent': 'Toxic-MD', Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    const data = await res.json();
    const latest = String(data.tag_name || '').replace(/^v/i, '');
    const notes = String(data.body || '').trim();
    return {
        current,
        latest,
        notes,
        url: data.html_url || `https://github.com/${REPO}/releases`,
        publishedAt: data.published_at || '',
        updateAvailable: latest ? compareVersions(latest, current) > 0 : false,
        isLatestVersion: latest ? compareVersions(latest, current) <= 0 : true
    };
}

function readNotified() {
    try {
        return JSON.parse(fs.readFileSync(notifiedFile, 'utf8'));
    } catch {
        return {};
    }
}

function writeNotified(obj) {
    try {
        fs.mkdirSync(path.dirname(notifiedFile), { recursive: true });
        fs.writeFileSync(notifiedFile, JSON.stringify(obj));
    } catch {}
}

export function updateSteps() {
    return [
        'Run .update in the bot chat — it pulls the latest code and restarts',
        'Or manually: download the latest release from github.com/xhclintohn/Toxic-MD/releases',
        'Replace the bot files, keeping your Session folder, whatsasena.json and database folder',
        'Run npm install if package.json changed, then restart the bot'
    ];
}

export async function notifyOwnerOfUpdate(client) {
    let info;
    try {
        info = await checkForUpdate();
    } catch {
        return { checked: false };
    }
    const today = todayEAT();
    const state = await getUpdateState();
    if (!state) {
        const notified = readNotified();
        if (!info.updateAvailable) return { checked: true, updateAvailable: false, isLatestVersion: true };
        if (notified.latest === info.latest && notified.date === today) return { checked: true, updateAvailable: true, alreadyNotified: true };
        const botJid = getBotJid(client);
        if (!botJid) return { checked: true, updateAvailable: true };
        await client.sendMessage(botJid, { text: buildUpdateMessage(info) });
        writeNotified({ latest: info.latest, date: today });
        return { checked: true, updateAvailable: true, notified: true };
    }
    state.currentVersion = info.current;
    state.latestVersion = info.latest;
    state.isLatestVersion = info.isLatestVersion;
    state.lastCheckedAt = new Date().toISOString();
    if (info.isLatestVersion) {
        await saveUpdateState(state);
        return { checked: true, updateAvailable: false, isLatestVersion: true, currentVersion: info.current, latestVersion: info.latest };
    }
    if (state.lastNotifiedVersion === info.latest && state.lastNotifiedDate === today) {
        await saveUpdateState(state);
        return { checked: true, updateAvailable: true, alreadyNotified: true, lastNotifiedDate: today };
    }
    const botJid = getBotJid(client);
    if (!botJid) return { checked: true, updateAvailable: true };
    await client.sendMessage(botJid, { text: buildUpdateMessage(info) });
    state.lastNotifiedVersion = info.latest;
    state.lastNotifiedDate = today;
    await saveUpdateState(state);
    return { checked: true, updateAvailable: true, notified: true, lastNotifiedDate: today };
}

export async function maybeSendTestUpdateAlert(client) {
    let fileArmed = false;
    try {
        fileArmed = !!JSON.parse(fs.readFileSync(testFlagFile, 'utf8')).armed;
    } catch {
        fileArmed = false;
    }
    if (fileArmed) {
        try { fs.unlinkSync(testFlagFile); } catch {}
    }
    const state = await getUpdateState();
    const armed = fileArmed || !!state?.testArmed;
    if (!armed) return { sent: false };
    if (state) {
        state.testArmed = false;
        state.testSentAt = new Date().toISOString();
        await saveUpdateState(state);
    }
    const current = readCurrentVersion();
    let notes = '';
    let url = `https://github.com/${REPO}/releases`;
    try {
        const live = await checkForUpdate();
        notes = live.notes || '';
        url = live.url || url;
    } catch {}
    const info = {
        current,
        latest: bumpPatch(current),
        notes,
        url,
        updateAvailable: true
    };
    const botJid = getBotJid(client);
    if (!botJid) return { sent: false };
    await client.sendMessage(botJid, { text: buildUpdateMessage(info) });
    return { sent: true, current, latest: info.latest };
}
