import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const storeFile = process.env.TOXIC_ATTENDANCE_FILE || path.join(__dirname, '..', 'data', 'attendance.json');

let cache = null;

function load() {
    if (cache) return cache;
    try {
        cache = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
        if (!cache || typeof cache !== 'object' || !cache.groups || typeof cache.groups !== 'object') cache = { groups: {} };
    } catch {
        cache = { groups: {} };
    }
    return cache;
}

function save() {
    try {
        fs.mkdirSync(path.dirname(storeFile), { recursive: true });
        fs.writeFileSync(storeFile + '.tmp', JSON.stringify(cache, null, 2));
        fs.renameSync(storeFile + '.tmp', storeFile);
    } catch {}
}

export function getAttendance(chat) {
    return load().groups[chat] || null;
}

export function startAttendance(chat, title, starter) {
    const data = load();
    if (data.groups[chat]) return null;
    data.groups[chat] = {
        title: String(title || '').trim(),
        startedBy: starter?.label || '',
        startedAt: Date.now(),
        members: []
    };
    save();
    return data.groups[chat];
}

export function checkInAttendance(chat, identity) {
    const session = getAttendance(chat);
    if (!session) return { session: null, already: false };
    const keys = identity?.keys || [];
    const already = session.members.some(member => member.keys.some(key => keys.includes(key)));
    if (!already) {
        session.members.push({
            keys,
            label: identity?.label || '@user',
            mentionJid: identity?.mentionJid || '',
            at: Date.now()
        });
        save();
    }
    return { session, already };
}

export function deleteAttendance(chat) {
    const data = load();
    if (!data.groups[chat]) return null;
    const session = data.groups[chat];
    delete data.groups[chat];
    save();
    return session;
}

export function _resetAttendanceForTests() {
    cache = { groups: {} };
}
