const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

export function decodeEntities(text) {
    return String(text || '')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;|&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&nbsp;/g, ' ')
        .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

export function stripHtml(html) {
    return decodeEntities(String(html || '')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
        .replace(/<[^>]+>/g, ' '))
        .split('\n')
        .map(line => line.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join('\n');
}

async function fetchBounded(url, { timeout = 12000, headers = {} } = {}) {
    const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: '*/*', ...headers },
        signal: AbortSignal.timeout(timeout),
        redirect: 'follow'
    });
    return res;
}

export async function fetchJsonBounded(url, opts = {}) {
    const res = await fetchBounded(url, { ...opts, headers: { Accept: 'application/json', ...(opts.headers || {}) } });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    if (!res.ok) {
        const err = new Error(json?.error || json?.message || `HTTP ${res.status}`);
        err.status = res.status;
        err.json = json;
        throw err;
    }
    if (!json) throw new Error('Bad response from server');
    return json;
}

export async function fetchTextBounded(url, opts = {}) {
    const res = await fetchBounded(url, opts);
    const text = await res.text();
    if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.status = res.status;
        throw err;
    }
    return text;
}

export async function fetchBufferBounded(url, { timeout = 15000, headers = {}, typePrefix = '', maxBytes = 32 * 1024 * 1024 } = {}) {
    const res = await fetchBounded(url, { timeout, headers });
    if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.status = res.status;
        throw err;
    }
    const type = res.headers.get('content-type') || '';
    if (typePrefix && !type.toLowerCase().startsWith(typePrefix)) {
        throw new Error(`Unexpected file type: ${type || 'unknown'}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length) throw new Error('Empty file returned');
    if (buf.length > maxBytes) throw new Error('File is too big to send');
    return { buffer: buf, contentType: type };
}

export async function searchAppleMusic(query) {
    const json = await fetchJsonBounded(`https://api.siputzx.my.id/api/s/applemusic?query=${encodeURIComponent(query)}&region=id`, { timeout: 15000 });
    const list = Array.isArray(json.data) ? json.data : (Array.isArray(json.data?.result) ? json.data.result : []);
    const hit = list.find(item => item && typeof item.link === 'string' && item.link.includes('music.apple.com'));
    if (!hit) throw new Error('No Apple Music result for that search');
    return {
        title: String(hit.title || 'Apple Music'),
        artist: String(hit.artist || ''),
        image: hit.image || null,
        link: hit.link
    };
}

export async function pixeldrainInfo(id) {
    const json = await fetchJsonBounded(`https://pixeldrain.com/api/file/${encodeURIComponent(id)}/info`, { timeout: 12000 });
    if (json.success !== true) throw new Error(json.message || 'File not found on Pixeldrain');
    return {
        id: json.id || id,
        name: String(json.name || 'pixeldrain-file'),
        size: Number(json.size) || 0,
        mimeType: json.mime_type || 'application/octet-stream',
        views: json.views,
        downloads: json.downloads,
        uploaded: json.date_upload || null,
        thumbnail: json.thumbnail_href ? `https://pixeldrain.com/api${json.thumbnail_href}` : null,
        downloadUrl: `https://pixeldrain.com/api/file/${encodeURIComponent(json.id || id)}`
    };
}

export function parseSfileSearch(html) {
    const results = [];
    const seen = new Set();
    const pattern = /<a[^>]+href=["']((?:https?:\/\/sfile\.mobi)?\/[A-Za-z0-9]+\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let match;
    while ((match = pattern.exec(html)) && results.length < 10) {
        const link = match[1].startsWith('http') ? match[1] : `https://sfile.mobi${match[1]}`;
        const title = stripHtml(match[2]).replace(/\s+/g, ' ').trim();
        if (!title || seen.has(link)) continue;
        seen.add(link);
        results.push({ title: title.slice(0, 120), link });
    }
    return results;
}

export async function searchSfile(query) {
    const html = await fetchTextBounded(`https://sfile.mobi/search.php?q=${encodeURIComponent(query)}&page=1`, { timeout: 15000 });
    const results = parseSfileSearch(html);
    if (!results.length) throw new Error('No Sfile results for that search');
    return results;
}

export function parseMoewalls(html) {
    const results = [];
    const seen = new Set();
    const pattern = /<a[^>]+href=["'](https:\/\/moewalls\.com\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let match;
    while ((match = pattern.exec(html)) && results.length < 20) {
        const link = decodeEntities(match[1]);
        if (seen.has(link) || /\/(category|tag|page|author)\//.test(link) || link === 'https://moewalls.com/') continue;
        const inner = match[2];
        const img = inner.match(/<img[^>]+(?:data-src|src)=["']([^"']+)["']/i);
        const alt = inner.match(/alt=["']([^"']*)["']/i);
        const image = img ? decodeEntities(img[1]) : null;
        if (!image || !/^https?:\/\//.test(image)) continue;
        seen.add(link);
        results.push({
            title: decodeEntities(alt?.[1] || '').trim() || 'Live wallpaper',
            image,
            link,
            resolution: null,
            description: 'Live wallpaper preview from MoeWalls'
        });
    }
    return results;
}

export async function searchMoewalls(query) {
    const html = await fetchTextBounded(`https://moewalls.com/?s=${encodeURIComponent(query)}`, { timeout: 15000 });
    const results = parseMoewalls(html);
    if (!results.length) throw new Error('No MoeWalls results for that search');
    return results;
}

export async function traceMoeSearch(imageUrl) {
    let json;
    try {
        json = await fetchJsonBounded(`https://api.trace.moe/search?url=${encodeURIComponent(imageUrl)}`, { timeout: 15000 });
    } catch (e) {
        if (e.status === 402 || e.status === 429) {
            const err = new Error('Anime scene search quota is used up for now. Try again later.');
            err.code = 'QUOTA';
            throw err;
        }
        throw e;
    }
    if (json.error) throw new Error(String(json.error));
    const quota = Number(json.quota);
    const quotaUsed = Number(json.quotaUsed);
    if (Number.isFinite(quota) && Number.isFinite(quotaUsed) && quotaUsed >= quota) {
        const err = new Error('Anime scene search quota is used up for now. Try again later.');
        err.code = 'QUOTA';
        throw err;
    }
    const hit = Array.isArray(json.result) ? json.result[0] : null;
    if (!hit) throw new Error('No anime scene matched that image');
    return {
        anilistId: hit.anilist ?? null,
        filename: String(hit.filename || 'Unknown'),
        episode: hit.episode ?? null,
        at: Number(hit.at) || 0,
        from: Number(hit.from) || 0,
        to: Number(hit.to) || 0,
        similarity: Number(hit.similarity) || 0,
        video: hit.video || null,
        image: hit.image || null,
        quotaLeft: Number.isFinite(quota) && Number.isFinite(quotaUsed) ? Math.max(quota - quotaUsed, 0) : null
    };
}

export function memegenUrl(top, bottom, backgroundUrl) {
    const clean = (value) => encodeURIComponent(String(value || ' ').trim() || ' ');
    return `https://api.memegen.link/images/custom/${clean(top)}/${clean(bottom)}.png?background=${encodeURIComponent(backgroundUrl)}`;
}

export function parseIgProfile(html, username, source) {
    const meta = (property) => {
        const match = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']*)["']`, 'i'))
            || html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${property}["']`, 'i'));
        return match ? decodeEntities(match[1]).trim() : '';
    };
    const text = stripHtml(html);
    const count = (label) => {
        const match = text.match(new RegExp(`([\\d][\\d,.]*\\s*[KMB]?)\\s*${label}`, 'i'))
            || text.match(new RegExp(`${label}\\s*[:\\-]?\\s*([\\d][\\d,.]*\\s*[KMB]?)`, 'i'));
        return match ? match[1].replace(/\s+/g, '') : null;
    };
    const title = meta('og:title');
    const description = meta('og:description') || meta('description');
    const image = meta('og:image');
    const followers = count('followers');
    const following = count('following');
    const posts = count('posts');
    if (!title && !description && !followers && !posts) return null;
    return {
        username,
        source,
        title: title || `@${username}`,
        description: description.slice(0, 300),
        image: image && /^https?:\/\//.test(image) ? image : null,
        followers,
        following,
        posts,
        profileUrl: `https://www.instagram.com/${encodeURIComponent(username)}/`
    };
}

export async function igStalk(username) {
    const clean = String(username || '').trim().replace(/^@/, '').replace(/[^A-Za-z0-9._]/g, '');
    if (!clean) throw new Error('Give me an Instagram username');
    const errors = [];
    for (const host of ['greatfon.io', 'dumpor.io']) {
        try {
            const html = await fetchTextBounded(`https://${host}/v/${encodeURIComponent(clean)}`, {
                timeout: 15000,
                headers: { Referer: `https://${host}/` }
            });
            const profile = parseIgProfile(html, clean, host);
            if (profile) return profile;
            errors.push(`${host}: no profile data`);
        } catch (e) {
            errors.push(`${host}: ${e.message}`);
        }
    }
    throw new Error(`Could not load that Instagram profile (${errors.join(', ')})`);
}

export function parsePrimbonName(html) {
    const text = stripHtml(html);
    const start = text.search(/arti nama/i);
    const slice = start >= 0 ? text.slice(start) : text;
    const lines = slice.split('\n').filter(line => !/primbon\.com|home|menu|copyright/i.test(line));
    const out = lines.join('\n').trim().slice(0, 1500);
    if (out.length < 20) throw new Error('No meaning found for that name');
    return out;
}

export async function primbonName(name) {
    const html = await fetchTextBounded(`https://primbon.com/arti_nama.php?nama1=${encodeURIComponent(name)}&proses=+Submit%21+`, { timeout: 12000 });
    return parsePrimbonName(html);
}

export function parseKusonime(html) {
    const results = [];
    const seen = new Set();
    const pattern = /<a[^>]+href=["'](https:\/\/kusonime\.com\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let match;
    while ((match = pattern.exec(html)) && results.length < 10) {
        const link = decodeEntities(match[1]);
        const title = stripHtml(match[2]).replace(/\s+/g, ' ').trim();
        if (!title || title.length < 8 || seen.has(link)) continue;
        if (/\/(category|tag|page|genre|season|type)\//.test(link)) continue;
        seen.add(link);
        results.push({ title: title.slice(0, 140), link });
    }
    return results;
}

export async function searchKusonime(query) {
    const html = await fetchTextBounded(`https://kusonime.com/?s=${encodeURIComponent(query)}&post_type=post`, { timeout: 15000 });
    const results = parseKusonime(html);
    if (!results.length) throw new Error('No Kusonime results for that search');
    return results;
}

export async function fetchAyah(number) {
    const n = Number(number);
    if (!Number.isInteger(n) || n < 1 || n > 6236) throw new Error('Ayah number must be between 1 and 6236');
    const json = await fetchJsonBounded(`https://api.alquran.cloud/v1/ayah/${n}/ar.alafasy`, { timeout: 12000 });
    const data = json.data;
    if (!data?.text) throw new Error('Ayah not found');
    return {
        number: data.number || n,
        text: String(data.text),
        audio: data.audio || null,
        numberInSurah: data.numberInSurah ?? null,
        surahName: data.surah?.englishName || 'Unknown',
        surahNumber: data.surah?.number ?? null,
        surahArabic: data.surah?.name || ''
    };
}

export async function tetyysTts(text) {
    const clean = String(text || '').slice(0, 500);
    const url = `https://tetyys.com/SAPI4/SAPI4?text=${encodeURIComponent(clean)}&voice=Sam&pitch=140&speed=157`;
    return fetchBufferBounded(url, { timeout: 15000, typePrefix: 'audio/', maxBytes: 16 * 1024 * 1024 });
}

export function chessboardUrl(fen) {
    const board = String(fen || '').trim().split(/\s+/)[0];
    const ranks = board.split('/');
    if (ranks.length !== 8) return null;
    for (const rank of ranks) {
        if (!/^[pnbrqkPNBRQK1-8]+$/.test(rank)) return null;
        const squares = [...rank].reduce((sum, ch) => sum + (/\d/.test(ch) ? Number(ch) : 1), 0);
        if (squares !== 8) return null;
    }
    return `https://chessboardimage.com/${board}.png`;
}

export function formatBytes(bytes) {
    const size = Number(bytes) || 0;
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
