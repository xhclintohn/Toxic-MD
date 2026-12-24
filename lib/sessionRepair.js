import fs from 'fs';
import path from 'path';

const KEEP_FILES = ['auth.db', 'creds.json'];
const KEEP_PREFIXES = ['lid-mapping-'];

export function pruneSessionFolder(sessionDir) {
    let removed = 0;
    if (!fs.existsSync(sessionDir)) return removed;
    for (const file of fs.readdirSync(sessionDir)) {
        if (KEEP_FILES.includes(file)) continue;
        if (KEEP_PREFIXES.some(prefix => file.startsWith(prefix))) continue;
        try {
            fs.rmSync(path.join(sessionDir, file), { recursive: true, force: true });
            removed++;
        } catch {}
    }
    return removed;
}

export function wipeSessionFolder(sessionDir) {
    try { fs.rmSync(sessionDir, { recursive: true, force: true }); } catch {}
    try { fs.mkdirSync(sessionDir, { recursive: true }); } catch {}
}

export function shouldRepair({ streak, threshold = 5, repairsInWindow = 0, maxRepairs = 3 }) {
    if (streak < threshold) return false;
    if (repairsInWindow >= maxRepairs) return false;
    return true;
}
