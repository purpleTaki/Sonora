import type { LrcLine, LyricsData } from '../types/music';

function cleanTrackQuery(input: string): string {
  return input
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(feat\.?|ft\.?|official\s+audio|official\s+video|lyrics|hd|hq|remastered)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseLrcTimestamps(lrcText: string): LrcLine[] {
  const lines: LrcLine[] = [];
  const rows = lrcText.split(/\r?\n/);

  for (const row of rows) {
    const timeTags = [...row.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
    if (timeTags.length === 0) continue;

    const text = row.replace(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g, '').trim();
    for (const match of timeTags) {
      const mins = Number.parseInt(match[1], 10);
      const secs = Number.parseInt(match[2], 10);
      const fracRaw = match[3] || '0';
      const frac = Number.parseInt(fracRaw.padEnd(3, '0').slice(0, 3), 10) / 1000;
      const time = mins * 60 + secs + frac;
      lines.push({ time, text: text || '···' });
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

interface LrcLibRecord {
  trackName?: string;
  artistName?: string;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

async function fetchFromLrcLib(artist: string, title: string, duration?: number): Promise<LyricsData | null> {
  const cleanTitle = cleanTrackQuery(title);
  const cleanArtist = artist && artist !== 'Unknown Artist' ? cleanTrackQuery(artist) : '';
  if (!cleanTitle) return null;

  // Try exact get endpoint first when artist is known
  if (cleanArtist) {
    const params = new URLSearchParams({
      artist_name: cleanArtist,
      track_name: cleanTitle,
    });
    if (duration && duration > 0) {
      params.set('duration', String(Math.round(duration)));
    }

    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      signal: AbortSignal.timeout(7000),
    });

    if (res.ok) {
      const item = (await res.json()) as LrcLibRecord;
      if (item.syncedLyrics || item.plainLyrics) {
        const synced = item.syncedLyrics ? parseLrcTimestamps(item.syncedLyrics) : null;
        return {
          plain: item.plainLyrics || null,
          synced: synced && synced.length > 0 ? synced : null,
          source: 'lrclib',
          fetchedAt: Date.now(),
        };
      }
    }
  }

  // Fallback to LRCLIB search endpoint
  const query = cleanArtist ? `${cleanArtist} ${cleanTitle}` : cleanTitle;
  const searchRes = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`, {
    signal: AbortSignal.timeout(7000),
  });

  if (!searchRes.ok) return null;
  const list = (await searchRes.json()) as LrcLibRecord[];
  const best = list.find((item) => item.syncedLyrics || item.plainLyrics);
  if (!best) return null;

  const synced = best.syncedLyrics ? parseLrcTimestamps(best.syncedLyrics) : null;
  return {
    plain: best.plainLyrics || null,
    synced: synced && synced.length > 0 ? synced : null,
    source: 'lrclib',
    fetchedAt: Date.now(),
  };
}

async function fetchFromLyricsOvh(artist: string, title: string): Promise<LyricsData | null> {
  const cleanTitle = cleanTrackQuery(title);
  const cleanArtist = artist && artist !== 'Unknown Artist' ? cleanTrackQuery(artist) : '';
  if (!cleanTitle || !cleanArtist) return null;

  const res = await fetch(
    `https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(cleanTitle)}`,
    { signal: AbortSignal.timeout(7000) }
  );
  if (!res.ok) return null;

  const data = (await res.json()) as { lyrics?: string };
  if (!data.lyrics || !data.lyrics.trim()) return null;

  return {
    plain: data.lyrics.trim(),
    synced: null,
    source: 'lyrics.ovh',
    fetchedAt: Date.now(),
  };
}

export async function lookupLyricsOnline(
  artist: string,
  title: string,
  duration?: number
): Promise<{ status: 'found' | 'not_found' | 'offline' | 'error'; lyrics: LyricsData | null }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { status: 'offline', lyrics: null };
  }

  try {
    const lrcResult = await fetchFromLrcLib(artist, title, duration);
    if (lrcResult) {
      return { status: 'found', lyrics: lrcResult };
    }
  } catch {
    // Try secondary source
  }

  try {
    const ovhResult = await fetchFromLyricsOvh(artist, title);
    if (ovhResult) {
      return { status: 'found', lyrics: ovhResult };
    }
    return { status: 'not_found', lyrics: null };
  } catch {
    return { status: 'error', lyrics: null };
  }
}
