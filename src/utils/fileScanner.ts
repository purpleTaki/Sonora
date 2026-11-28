export function isMp3File(file: File): boolean {
  const lower = file.name.toLowerCase();
  return lower.endsWith('.mp3') || file.type === 'audio/mpeg' || file.type === 'audio/mp3';
}

interface FileSystemEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (success: (file: File) => void, error?: (err: unknown) => void) => void;
  createReader?: () => {
    readEntries: (
      success: (entries: FileSystemEntryLike[]) => void,
      error?: (err: unknown) => void
    ) => void;
  };
}

async function readAllDirectoryEntries(reader: NonNullable<FileSystemEntryLike['createReader']> extends () => infer R ? R : never): Promise<FileSystemEntryLike[]> {
  const entries: FileSystemEntryLike[] = [];
  let batch: FileSystemEntryLike[] = [];
  do {
    batch = await new Promise<FileSystemEntryLike[]>((resolve) => {
      reader.readEntries(
        (res) => resolve(res),
        () => resolve([])
      );
    });
    entries.push(...batch);
  } while (batch.length > 0);
  return entries;
}

async function traverseEntry(entry: FileSystemEntryLike): Promise<File[]> {
  if (entry.isFile && entry.file) {
    return new Promise((resolve) => {
      entry.file!(
        (file) => resolve(isMp3File(file) ? [file] : []),
        () => resolve([])
      );
    });
  }

  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    const children = await readAllDirectoryEntries(reader);
    const nested = await Promise.all(children.map((child) => traverseEntry(child)));
    return nested.flat();
  }

  return [];
}

export async function extractMp3FilesFromDataTransfer(dataTransfer: DataTransfer): Promise<File[]> {
  const items = Array.from(dataTransfer.items || []);
  const entries = items
    .map((item) => {
      const getter = (item as unknown as { webkitGetAsEntry?: () => FileSystemEntryLike | null }).webkitGetAsEntry;
      return getter ? getter.call(item) : null;
    })
    .filter((entry): entry is FileSystemEntryLike => Boolean(entry));

  if (entries.length > 0) {
    const collected = await Promise.all(entries.map((entry) => traverseEntry(entry)));
    const flat = collected.flat();
    if (flat.length > 0) return flat;
  }

  return Array.from(dataTransfer.files || []).filter(isMp3File);
}

export function extractMp3FilesFromFileList(fileList: FileList | null): File[] {
  if (!fileList) return [];
  return Array.from(fileList)
    .filter(isMp3File)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

export function readAudioDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';

    const cleanup = (val: number) => {
      audio.removeAttribute('src');
      audio.load();
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(val) && val > 0 ? val : 0);
    };

    const timer = window.setTimeout(() => cleanup(0), 4000);

    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      cleanup(audio.duration);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      cleanup(0);
    };
    audio.src = url;
  });
}
