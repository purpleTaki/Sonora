import { useCallback, useEffect, useRef, useState } from 'react';
import type { LyricsData, LyricsStatus, StorageStats, Track } from '../types/music';
import { compressImageToDataUrl, lookupCoverArtOnline } from '../utils/coverArtLookup';
import { readAudioDuration } from '../utils/fileScanner';
import { buildFileSignature, parseFilenameMetadata } from '../utils/filenameParser';
import { parseID3FromFile } from '../utils/id3Parser';
import { lookupLyricsOnline, parseLrcTimestamps } from '../utils/lyricsLookup';
import {
  clearAllFromDb,
  deleteTrackFromDb,
  getAllTrackMeta,
  getAudioBlob,
  getStorageStats,
  getTrackMeta,
  saveAudioBlob,
  saveTrackMeta,
} from '../utils/storageDb';

export interface ImportProgress {
  total: number;
  processed: number;
}

export function useMusicLibrary() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [isHydrating, setIsHydrating] = useState(true);
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [storageStats, setStorageStats] = useState<StorageStats>({
    usageBytes: null,
    quotaBytes: null,
    persistedAudioCount: 0,
    metadataCount: 0,
    warningMessage: null,
  });
  const [lyricsStatusMap, setLyricsStatusMap] = useState<Record<string, LyricsStatus>>({});

  const objectUrlsRef = useRef<Set<string>>(new Set());
  const tracksRef = useRef<Track[]>([]);
  tracksRef.current = tracks;

  const refreshStorageStats = useCallback(async () => {
    const stats = await getStorageStats();
    setStorageStats(stats);
  }, []);

  // Hydrate persisted tracks from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      setIsHydrating(true);
      try {
        const metas = await getAllTrackMeta();
        const hydrated: Track[] = await Promise.all(
          metas.map(async (meta) => {
            let objectUrl: string | null = null;
            let hasPlayableAudio = false;
            if (meta.audioPersisted) {
              const blob = await getAudioBlob(meta.signature);
              if (blob) {
                objectUrl = URL.createObjectURL(blob);
                objectUrlsRef.current.add(objectUrl);
                hasPlayableAudio = true;
              }
            }
            return {
              ...meta,
              id: meta.signature,
              objectUrl,
              hasPlayableAudio,
              audioPersisted: hasPlayableAudio,
            };
          })
        );

        if (!cancelled) {
          setTracks(hydrated);
          await refreshStorageStats();
        }
      } finally {
        if (!cancelled) setIsHydrating(false);
      }
    }

    hydrate();

    return () => {
      cancelled = true;
      for (const url of objectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      objectUrlsRef.current.clear();
    };
  }, [refreshStorageStats]);

  const enrichCoverOnline = useCallback(async (track: Track) => {
    if (track.coverDataUrl || track.coverLookupAttempted) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const fetched = await lookupCoverArtOnline(track.artist, track.title);

    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== track.id) return t;
        if (t.coverDataUrl) return t; // Do not overwrite if user uploaded custom art meanwhile
        const updated: Track = {
          ...t,
          coverDataUrl: fetched,
          coverSource: fetched ? 'online' : 'none',
          coverLookupAttempted: true,
        };
        const { id: _id, objectUrl: _u, hasPlayableAudio: _p, ...meta } = updated;
        void saveTrackMeta(meta);
        return updated;
      })
    );
  }, []);

  const importFiles = useCallback(
    async (files: File[]): Promise<Track[]> => {
      if (files.length === 0) return [];
      setImportProgress({ total: files.length, processed: 0 });

      const importedTracks: Track[] = [];
      let processed = 0;

      const processSingleFile = async (file: File): Promise<Track> => {
        const signature = buildFileSignature(file);
        const existingInState = tracksRef.current.find((t) => t.signature === signature);

        const freshObjectUrl = URL.createObjectURL(file);
        objectUrlsRef.current.add(freshObjectUrl);

        if (existingInState) {
          if (existingInState.objectUrl && existingInState.objectUrl !== freshObjectUrl) {
            URL.revokeObjectURL(existingInState.objectUrl);
            objectUrlsRef.current.delete(existingInState.objectUrl);
          }

          let audioPersisted = existingInState.audioPersisted;
          let storageNotice = existingInState.storageNotice;
          if (!audioPersisted) {
            const res = await saveAudioBlob(signature, file);
            audioPersisted = res.persisted;
            storageNotice = res.notice;
          }

          const updated: Track = {
            ...existingInState,
            objectUrl: freshObjectUrl,
            hasPlayableAudio: true,
            audioPersisted,
            storageNotice,
          };
          const { id: _id, objectUrl: _u, hasPlayableAudio: _p, ...meta } = updated;
          await saveTrackMeta(meta);
          return updated;
        }

        // Check if metadata already exists in IndexedDB from an earlier session
        const savedMeta = await getTrackMeta(signature);
        if (savedMeta) {
          let audioPersisted = savedMeta.audioPersisted;
          let storageNotice = savedMeta.storageNotice;
          if (!audioPersisted) {
            const res = await saveAudioBlob(signature, file);
            audioPersisted = res.persisted;
            storageNotice = res.notice;
          }
          const duration = savedMeta.duration > 0 ? savedMeta.duration : await readAudioDuration(file);
          const restored: Track = {
            ...savedMeta,
            duration,
            audioPersisted,
            storageNotice,
            id: signature,
            objectUrl: freshObjectUrl,
            hasPlayableAudio: true,
          };
          const { id: _id, objectUrl: _u, hasPlayableAudio: _p, ...meta } = restored;
          await saveTrackMeta(meta);
          return restored;
        }

        // New track: parse ID3 + filename fallback + duration + audio cache
        const [id3, duration] = await Promise.all([
          parseID3FromFile(file),
          readAudioDuration(file),
        ]);

        const fallback = parseFilenameMetadata(file.name);
        const title = id3.title?.trim() || fallback.title;
        const artist = id3.artist?.trim() || fallback.artist;
        const album = id3.album?.trim() || '';

        let coverDataUrl: string | null = null;
        if (id3.coverDataUrl) {
          coverDataUrl = (await compressImageToDataUrl(id3.coverDataUrl, 640, 0.85)) || id3.coverDataUrl;
        }

        let embeddedLyricsData: LyricsData | null = null;
        if (id3.embeddedLyrics) {
          const synced = parseLrcTimestamps(id3.embeddedLyrics);
          embeddedLyricsData = {
            plain: id3.embeddedLyrics,
            synced: synced.length > 0 ? synced : null,
            source: 'embedded',
            fetchedAt: Date.now(),
          };
        }

        const audioCache = await saveAudioBlob(signature, file);

        const newTrack: Track = {
          id: signature,
          signature,
          fileName: file.name,
          fileSize: file.size,
          lastModified: file.lastModified,
          title,
          artist,
          album,
          duration,
          coverDataUrl,
          coverSource: coverDataUrl ? 'embedded' : 'none',
          coverLookupAttempted: Boolean(coverDataUrl),
          lyrics: embeddedLyricsData,
          lyricsLookupAttempted: Boolean(embeddedLyricsData),
          isMetadataEdited: false,
          audioPersisted: audioCache.persisted,
          storageNotice: audioCache.notice,
          addedAt: Date.now(),
          objectUrl: freshObjectUrl,
          hasPlayableAudio: true,
        };

        const { id: _id, objectUrl: _u, hasPlayableAudio: _p, ...metaToSave } = newTrack;
        const metaSaveRes = await saveTrackMeta(metaToSave);
        if (!metaSaveRes.ok && metaSaveRes.notice) {
          newTrack.storageNotice = metaSaveRes.notice;
        }

        return newTrack;
      };

      // Process in batches of 3 to keep UI responsive
      const batchSize = 3;
      for (let i = 0; i < files.length; i += batchSize) {
        const slice = files.slice(i, i + batchSize);
        const results = await Promise.all(slice.map(processSingleFile));
        importedTracks.push(...results);
        processed += slice.length;
        setImportProgress({ total: files.length, processed });

        setTracks((prev) => {
          const next = [...prev];
          for (const item of results) {
            const idx = next.findIndex((t) => t.id === item.id);
            if (idx >= 0) {
              next[idx] = item;
            } else {
              next.push(item);
            }
          }
          return next;
        });
      }

      setImportProgress(null);
      await refreshStorageStats();

      // Trigger background online cover art lookup for tracks lacking embedded art
      for (const track of importedTracks) {
        if (!track.coverDataUrl && !track.coverLookupAttempted) {
          void enrichCoverOnline(track);
        }
      }

      return importedTracks;
    },
    [enrichCoverOnline, refreshStorageStats]
  );

  const updateTrackMetadata = useCallback(
    async (
      trackId: string,
      updates: { title: string; artist: string; album: string }
    ) => {
      const target = tracksRef.current.find((t) => t.id === trackId);
      if (!target) return;

      const trimmedTitle = updates.title.trim() || target.title;
      const trimmedArtist = updates.artist.trim() || 'Unknown Artist';
      const trimmedAlbum = updates.album.trim();

      const metadataChanged =
        trimmedTitle !== target.title || trimmedArtist !== target.artist;

      const updated: Track = {
        ...target,
        title: trimmedTitle,
        artist: trimmedArtist,
        album: trimmedAlbum,
        isMetadataEdited: true,
        // Allow fresh lookup if metadata changed and no custom/embedded art or lyrics
        coverLookupAttempted:
          target.coverSource === 'custom' || target.coverSource === 'embedded'
            ? target.coverLookupAttempted
            : metadataChanged
              ? false
              : target.coverLookupAttempted,
        coverDataUrl:
          target.coverSource === 'online' && metadataChanged ? null : target.coverDataUrl,
        coverSource:
          target.coverSource === 'online' && metadataChanged ? 'none' : target.coverSource,
        lyricsLookupAttempted:
          target.lyrics?.source === 'manual' || target.lyrics?.source === 'embedded'
            ? target.lyricsLookupAttempted
            : metadataChanged
              ? false
              : target.lyricsLookupAttempted,
        lyrics:
          target.lyrics &&
          target.lyrics.source !== 'manual' &&
          target.lyrics.source !== 'embedded' &&
          metadataChanged
            ? null
            : target.lyrics,
      };

      setTracks((prev) => prev.map((t) => (t.id === trackId ? updated : t)));
      const { id: _id, objectUrl: _u, hasPlayableAudio: _p, ...meta } = updated;
      await saveTrackMeta(meta);

      if (!updated.coverDataUrl && !updated.coverLookupAttempted) {
        void enrichCoverOnline(updated);
      }
    },
    [enrichCoverOnline]
  );

  const setCustomCoverArt = useCallback(async (trackId: string, imageFile: File) => {
    const target = tracksRef.current.find((t) => t.id === trackId);
    if (!target) return;

    const dataUrl = await compressImageToDataUrl(imageFile, 720, 0.86);
    if (!dataUrl) return;

    const updated: Track = {
      ...target,
      coverDataUrl: dataUrl,
      coverSource: 'custom',
      coverLookupAttempted: true,
    };

    setTracks((prev) => prev.map((t) => (t.id === trackId ? updated : t)));
    const { id: _id, objectUrl: _u, hasPlayableAudio: _p, ...meta } = updated;
    const res = await saveTrackMeta(meta);
    if (!res.ok && res.notice) {
      setTracks((prev) =>
        prev.map((t) => (t.id === trackId ? { ...t, storageNotice: res.notice || null } : t))
      );
    }
    await refreshStorageStats();
  }, [refreshStorageStats]);

  const refreshCoverArtOnline = useCallback(async (trackId: string) => {
    const target = tracksRef.current.find((t) => t.id === trackId);
    if (!target) return;

    const fetched = await lookupCoverArtOnline(target.artist, target.title);
    const updated: Track = {
      ...target,
      coverDataUrl: fetched,
      coverSource: fetched ? 'online' : 'none',
      coverLookupAttempted: true,
    };
    setTracks((prev) => prev.map((t) => (t.id === trackId ? updated : t)));
    const { id: _id, objectUrl: _u, hasPlayableAudio: _p, ...meta } = updated;
    await saveTrackMeta(meta);
    await refreshStorageStats();
  }, [refreshStorageStats]);

  const fetchLyricsForTrack = useCallback(async (trackId: string, forceRefresh = false) => {
    const target = tracksRef.current.find((t) => t.id === trackId);
    if (!target) return;

    if (!forceRefresh && target.lyrics) {
      setLyricsStatusMap((prev) => ({ ...prev, [trackId]: 'found' }));
      return;
    }

    if (!forceRefresh && target.lyricsLookupAttempted && !target.lyrics) {
      setLyricsStatusMap((prev) => ({
        ...prev,
        [trackId]: navigator.onLine ? 'not_found' : 'offline',
      }));
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLyricsStatusMap((prev) => ({ ...prev, [trackId]: 'offline' }));
      return;
    }

    setLyricsStatusMap((prev) => ({ ...prev, [trackId]: 'loading' }));

    const result = await lookupLyricsOnline(target.artist, target.title, target.duration);

    setLyricsStatusMap((prev) => ({ ...prev, [trackId]: result.status }));

    if (result.status === 'offline') return;

    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== trackId) return t;
        const updated: Track = {
          ...t,
          lyrics: result.lyrics,
          lyricsLookupAttempted: result.status !== 'error',
        };
        const { id: _id, objectUrl: _u, hasPlayableAudio: _p, ...meta } = updated;
        void saveTrackMeta(meta);
        return updated;
      })
    );
  }, []);

  const saveManualLyrics = useCallback(async (trackId: string, rawLyrics: string) => {
    const target = tracksRef.current.find((t) => t.id === trackId);
    if (!target) return;

    const cleaned = rawLyrics.trim();
    const synced = cleaned ? parseLrcTimestamps(cleaned) : [];
    const lyricsData: LyricsData | null = cleaned
      ? {
          plain: cleaned,
          synced: synced.length > 0 ? synced : null,
          source: 'manual',
          fetchedAt: Date.now(),
        }
      : null;

    const updated: Track = {
      ...target,
      lyrics: lyricsData,
      lyricsLookupAttempted: true,
    };

    setTracks((prev) => prev.map((t) => (t.id === trackId ? updated : t)));
    setLyricsStatusMap((prev) => ({ ...prev, [trackId]: lyricsData ? 'found' : 'not_found' }));
    const { id: _id, objectUrl: _u, hasPlayableAudio: _p, ...meta } = updated;
    await saveTrackMeta(meta);
  }, []);

  const removeTrack = useCallback(
    async (trackId: string) => {
      const target = tracksRef.current.find((t) => t.id === trackId);
      if (target?.objectUrl) {
        URL.revokeObjectURL(target.objectUrl);
        objectUrlsRef.current.delete(target.objectUrl);
      }
      setTracks((prev) => prev.filter((t) => t.id !== trackId));
      await deleteTrackFromDb(trackId);
      await refreshStorageStats();
    },
    [refreshStorageStats]
  );

  const clearLibrary = useCallback(async () => {
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current.clear();
    setTracks([]);
    setLyricsStatusMap({});
    await clearAllFromDb();
    await refreshStorageStats();
  }, [refreshStorageStats]);

  return {
    tracks,
    isHydrating,
    importProgress,
    storageStats,
    lyricsStatusMap,
    importFiles,
    updateTrackMetadata,
    setCustomCoverArt,
    refreshCoverArtOnline,
    fetchLyricsForTrack,
    saveManualLyrics,
    removeTrack,
    clearLibrary,
  };
}
