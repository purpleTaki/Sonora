function normalizeQueryText(input: string): string {
  return input
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(feat\.?|ft\.?|official\s+audio|official\s+video|lyrics|hd|hq|remastered)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokensOverlap(a: string, b: string): boolean {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 1);
  const ta = clean(a);
  const tb = clean(b);
  if (ta.length === 0 || tb.length === 0) return false;
  const setB = new Set(tb);
  const matches = ta.filter((t) => setB.has(t)).length;
  return matches / Math.max(1, Math.min(ta.length, tb.length)) >= 0.4;
}

export async function compressImageToDataUrl(
  source: Blob | string,
  maxSize = 640,
  quality = 0.84
): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    let revokeUrl: string | null = null;
    img.onload = () => {
      try {
        const scale = Math.min(1, maxSize / Math.max(img.width || maxSize, img.height || maxSize));
        const targetW = Math.max(1, Math.round((img.width || maxSize) * scale));
        const targetH = Math.max(1, Math.round((img.height || maxSize) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof source === 'string' ? source : null);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      } catch {
        resolve(typeof source === 'string' ? source : null);
      } finally {
        if (revokeUrl) URL.revokeObjectURL(revokeUrl);
      }
    };

    img.onerror = () => {
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
      resolve(null);
    };

    if (typeof source === 'string') {
      img.src = source;
    } else {
      revokeUrl = URL.createObjectURL(source);
      img.src = revokeUrl;
    }
  });
}

async function fetchItunesArtwork(artist: string, title: string): Promise<string | null> {
  const cleanTitle = normalizeQueryText(title);
  const cleanArtist = artist && artist !== 'Unknown Artist' ? normalizeQueryText(artist) : '';
  const term = cleanArtist ? `${cleanArtist} ${cleanTitle}` : cleanTitle;
  if (!term) return null;

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=5`;
  const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    results?: Array<{
      artistName?: string;
      trackName?: string;
      artworkUrl100?: string;
    }>;
  };

  const results = data.results || [];
  for (const item of results) {
    if (!item.artworkUrl100) continue;
    const titleMatch = tokensOverlap(cleanTitle, item.trackName || '');
    const artistMatch = !cleanArtist || tokensOverlap(cleanArtist, item.artistName || '');
    if (titleMatch && artistMatch) {
      return item.artworkUrl100.replace(/100x100bb\.(jpg|png)$/i, '600x600bb.$1');
    }
  }

  // Fallback to top result if title strongly matches
  const first = results.find((r) => r.artworkUrl100 && tokensOverlap(cleanTitle, r.trackName || ''));
  return first?.artworkUrl100 ? first.artworkUrl100.replace(/100x100bb\.(jpg|png)$/i, '600x600bb.$1') : null;
}

async function fetchMusicBrainzArtwork(artist: string, title: string): Promise<string | null> {
  const cleanTitle = normalizeQueryText(title);
  const cleanArtist = artist && artist !== 'Unknown Artist' ? normalizeQueryText(artist) : '';
  if (!cleanTitle) return null;

  const query = cleanArtist
    ? `recording:"${cleanTitle}" AND artist:"${cleanArtist}"`
    : `recording:"${cleanTitle}"`;

  const res = await fetch(
    `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(query)}&limit=3&fmt=json`,
    {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    }
  );
  if (!res.ok) return null;

  const data = (await res.json()) as {
    recordings?: Array<{
      releases?: Array<{ id?: string }>;
    }>;
  };

  const releaseId = data.recordings?.[0]?.releases?.[0]?.id;
  if (!releaseId) return null;

  const coverUrl = `https://coverartarchive.org/release/${releaseId}/front-500`;
  const imgRes = await fetch(coverUrl, { signal: AbortSignal.timeout(7000) });
  if (!imgRes.ok) return null;
  const blob = await imgRes.blob();
  return await compressImageToDataUrl(blob, 600, 0.84);
}

export async function lookupCoverArtOnline(artist: string, title: string): Promise<string | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return null;
  }

  try {
    const itunesUrl = await fetchItunesArtwork(artist, title);
    if (itunesUrl) {
      try {
        const imgRes = await fetch(itunesUrl, { signal: AbortSignal.timeout(7000) });
        if (imgRes.ok) {
          const blob = await imgRes.blob();
          const dataUrl = await compressImageToDataUrl(blob, 600, 0.84);
          if (dataUrl) return dataUrl;
        }
      } catch {
        // Fallback to URL if CORS blocks blob fetch on image CDN
        return itunesUrl;
      }
    }
  } catch {
    // Continue to MusicBrainz fallback
  }

  try {
    return await fetchMusicBrainzArtwork(artist, title);
  } catch {
    return null;
  }
}

const ARTWORK_PALETTES = [
  ['#1E293B', '#EA580C', '#FDBA74'],
  ['#18181B', '#0D9488', '#5EEAD4'],
  ['#1E1B4B', '#4F46E5', '#A5B4FC'],
  ['#27272A', '#CA8A04', '#FDE047'],
  ['#1F2937', '#E11D48', '#FDA4AF'],
  ['#14281D', '#16A34A', '#86EFAC'],
  ['#2E1065', '#C026D3', '#F0ABFC'],
  ['#172554', '#0284C7', '#7DD3FC'],
];

export function getArtworkSeedVisuals(artist: string, title: string): {
  palette: [string, string, string];
  angle: number;
  initials: string;
} {
  const seedStr = `${artist}::${title}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const palette = ARTWORK_PALETTES[hash % ARTWORK_PALETTES.length] as [string, string, string];
  const angle = 115 + (hash % 130);
  const words = `${title}`.trim().split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : (words[0]?.slice(0, 2) || 'MP').toUpperCase();

  return { palette, angle, initials };
}
