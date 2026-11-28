import type { PersistedTrackMeta, StorageStats } from '../types/music';

const DB_NAME = 'sonora-player-db';
const DB_VERSION = 1;
const META_STORE = 'tracksMeta';
const AUDIO_STORE = 'audioBlobs';

// Cap single cached audio blob at 45 MB to avoid exhausting browser storage quotas abruptly
const MAX_SINGLE_AUDIO_CACHE_BYTES = 45 * 1024 * 1024;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'signature' });
      }
      if (!db.objectStoreNames.contains(AUDIO_STORE)) {
        db.createObjectStore(AUDIO_STORE);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Failed to open IndexedDB.'));
    };
  });

  return dbPromise;
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name || '';
  const message = (err as { message?: string }).message || '';
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    message.toLowerCase().includes('quota')
  );
}

export async function getAllTrackMeta(): Promise<PersistedTrackMeta[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const store = tx.objectStore(META_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as PersistedTrackMeta[]) || [];
        items.sort((a, b) => a.addedAt - b.addedAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getTrackMeta(signature: string): Promise<PersistedTrackMeta | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).get(signature);
      req.onsuccess = () => resolve((req.result as PersistedTrackMeta) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveTrackMeta(meta: PersistedTrackMeta): Promise<{ ok: boolean; notice?: string }> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readwrite');
      tx.objectStore(META_STORE).put(meta);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    });
    return { ok: true };
  } catch (err) {
    if (isQuotaError(err)) {
      // Retry without coverDataUrl if storage is nearly full
      try {
        const db = await openDb();
        const slimMeta: PersistedTrackMeta = {
          ...meta,
          coverDataUrl: null,
          storageNotice: 'Browser storage limit reached — artwork could not be cached locally.',
        };
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(META_STORE, 'readwrite');
          tx.objectStore(META_STORE).put(slimMeta);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        return { ok: false, notice: slimMeta.storageNotice || undefined };
      } catch {
        return {
          ok: false,
          notice: 'Browser storage is full — changes are active for this session only.',
        };
      }
    }
    return { ok: false, notice: 'Unable to save track metadata to browser storage.' };
  }
}

export async function getAudioBlob(signature: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, 'readonly');
      const req = tx.objectStore(AUDIO_STORE).get(signature);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveAudioBlob(
  signature: string,
  file: Blob
): Promise<{ persisted: boolean; notice: string | null }> {
  if (file.size > MAX_SINGLE_AUDIO_CACHE_BYTES) {
    return {
      persisted: false,
      notice: 'File exceeds 45 MB offline cache limit. Metadata is saved; re-select the MP3 on next visit to play.',
    };
  }

  try {
    if (navigator.storage?.estimate) {
      const { usage = 0, quota = 0 } = await navigator.storage.estimate();
      if (quota > 0 && usage + file.size > quota * 0.9) {
        return {
          persisted: false,
          notice: 'Browser storage quota is nearly full. Metadata is saved; re-select this file on next visit to play.',
        };
      }
    }

    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, 'readwrite');
      tx.objectStore(AUDIO_STORE).put(file, signature);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    });

    return { persisted: true, notice: null };
  } catch (err) {
    if (isQuotaError(err)) {
      return {
        persisted: false,
        notice: 'Browser storage limit reached — audio could not be cached offline. Metadata remains saved.',
      };
    }
    return {
      persisted: false,
      notice: 'Audio could not be cached in IndexedDB. Metadata remains saved for this file.',
    };
  }
}

export async function deleteTrackFromDb(signature: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([META_STORE, AUDIO_STORE], 'readwrite');
      tx.objectStore(META_STORE).delete(signature);
      tx.objectStore(AUDIO_STORE).delete(signature);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore delete errors
  }
}

export async function clearAllFromDb(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([META_STORE, AUDIO_STORE], 'readwrite');
      tx.objectStore(META_STORE).clear();
      tx.objectStore(AUDIO_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore clear errors
  }
}

export async function getStorageStats(): Promise<StorageStats> {
  const metas = await getAllTrackMeta();
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;

  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      usageBytes = typeof est.usage === 'number' ? est.usage : null;
      quotaBytes = typeof est.quota === 'number' ? est.quota : null;
    }
  } catch {
    // Ignore storage estimate failure
  }

  const persistedAudioCount = metas.filter((m) => m.audioPersisted).length;
  const unpersistedCount = metas.length - persistedAudioCount;
  let warningMessage: string | null = null;

  if (usageBytes !== null && quotaBytes !== null && quotaBytes > 0 && usageBytes / quotaBytes > 0.82) {
    warningMessage = 'Browser storage is above 80% capacity. New large MP3 files may only save metadata.';
  } else if (unpersistedCount > 0) {
    warningMessage = `${unpersistedCount} ${unpersistedCount === 1 ? 'track has' : 'tracks have'} metadata saved without offline audio due to browser size limits.`;
  }

  return {
    usageBytes,
    quotaBytes,
    persistedAudioCount,
    metadataCount: metas.length,
    warningMessage,
  };
}
