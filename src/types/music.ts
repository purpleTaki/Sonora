export type RepeatMode = 'off' | 'all' | 'one';

export type CoverSource = 'custom' | 'embedded' | 'online' | 'none';

export type LyricsStatus = 'idle' | 'loading' | 'found' | 'not_found' | 'offline' | 'error';

export interface LrcLine {
  time: number; // seconds
  text: string;
}

export interface LyricsData {
  plain: string | null;
  synced: LrcLine[] | null;
  source: 'embedded' | 'lrclib' | 'lyrics.ovh' | 'manual';
  fetchedAt: number;
}

export interface PersistedTrackMeta {
  signature: string;
  fileName: string;
  fileSize: number;
  lastModified: number;
  title: string;
  artist: string;
  album: string;
  duration: number; // seconds
  coverDataUrl: string | null;
  coverSource: CoverSource;
  coverLookupAttempted: boolean;
  lyrics: LyricsData | null;
  lyricsLookupAttempted: boolean;
  isMetadataEdited: boolean;
  audioPersisted: boolean;
  storageNotice: string | null;
  addedAt: number;
}

export interface Track extends PersistedTrackMeta {
  id: string;
  objectUrl: string | null;
  hasPlayableAudio: boolean;
}

export interface StorageStats {
  usageBytes: number | null;
  quotaBytes: number | null;
  persistedAudioCount: number;
  metadataCount: number;
  warningMessage: string | null;
}
