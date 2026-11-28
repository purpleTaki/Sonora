export interface ParsedFilename {
  title: string;
  artist: string;
}

export function buildFileSignature(file: Pick<File, 'name' | 'size' | 'lastModified'>): string {
  return `${file.name}::${file.size}::${file.lastModified}`;
}

export function parseFilenameMetadata(fileName: string): ParsedFilename {
  // Strip extension
  let base = fileName.replace(/\.mp3$/i, '').trim();

  // Strip common leading track numbers: "01 - ", "01. ", "01 ", "(01) ", "1_"
  base = base
    .replace(/^\(?\d{1,3}\)?[\s._-]+(?=\S)/, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Remove trailing bitrate/quality tags like [320kbps], (Official Audio), etc. only softly if needed
  const dashMatch = base.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (dashMatch) {
    const left = dashMatch[1].trim();
    const right = dashMatch[2].trim();
    if (left && right) {
      return {
        artist: left,
        title: right,
      };
    }
  }

  return {
    artist: 'Unknown Artist',
    title: base || 'Untitled Track',
  };
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let val = bytes / 1024;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(val >= 10 ? 1 : 2)} ${units[idx]}`;
}
