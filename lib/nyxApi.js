const NYX_BASE = 'https://apis.nyxtechs.net';
const PUBLIC_KEY = 'nyx_dbd357ab78b34c34a80cea6b';

export function nyxApiKey() {
  return process.env.NYX_API_KEY || PUBLIC_KEY;
}

async function nyxGetJson(path, params, timeout) {
  const key = nyxApiKey();
  const qs = new URLSearchParams({ apikey: key, ...params }).toString();
  const res = await fetch(`${NYX_BASE}${path}?${qs}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeout)
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Nyx API invalid JSON (HTTP ${res.status})`);
  }
  if (!res.ok || data?.success === false) {
    throw new Error(data?.error || `Nyx API HTTP ${res.status}`);
  }
  return data;
}

export async function nyxPlay(query, { timeout = 45000 } = {}) {
  const data = await nyxGetJson('/api/play', { q: String(query || '').trim() }, timeout);
  const link = data?.audio_url;
  if (!link || !/^https?:\/\//i.test(link)) {
    throw new Error('Nyx play: no audio link');
  }
  return {
    link,
    title: data.title || String(query || '').trim() || 'YouTube Audio',
    channel: data.channel || '',
    duration: data.duration ?? '',
    thumbnail: data.thumbnail || '',
    videoUrl: data.youtube_url || '',
    provider: 'nyx'
  };
}

export async function nyxWormgpt(prompt, { timeout = 60000 } = {}) {
  const data = await nyxGetJson('/api/ai/wormgpt', { prompt: String(prompt || '').trim() }, timeout);
  const reply = data?.response?.trim();
  if (!reply) {
    throw new Error('Nyx wormgpt: empty response');
  }
  return reply;
}
