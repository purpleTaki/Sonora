import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  FolderOpen,
  ImagePlus,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { Track } from '../types/music';
import { formatTime } from '../utils/filenameParser';
import { TrackArtwork } from './TrackArtwork';

interface TrackListProps {
  tracks: Track[];
  activeTrackId: string | null;
  isPlaying: boolean;
  heading: string;
  onSelectTrack: (trackId: string) => void;
  onRemoveTrack: (trackId: string) => void;
  onClearLibrary: () => void;
  onUpdateMetadata: (
    trackId: string,
    updates: { title: string; artist: string; album: string }
  ) => Promise<void>;
  onUploadCover: (trackId: string, file: File) => Promise<void>;
  onPickFiles: () => void;
  onPickFolder: () => void;
}

export const TrackList: React.FC<TrackListProps> = ({
  tracks,
  activeTrackId,
  isPlaying,
  heading,
  onSelectTrack,
  onRemoveTrack,
  onClearLibrary,
  onUpdateMetadata,
  onUploadCover,
  onPickFiles,
  onPickFolder,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftArtist, setDraftArtist] = useState('');
  const [draftAlbum, setDraftAlbum] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const rowCoverInputRef = useRef<HTMLInputElement | null>(null);
  const targetCoverTrackIdRef = useRef<string | null>(null);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.fileName.toLowerCase().includes(q)
    );
  }, [tracks, searchQuery]);

  const startEditing = (track: Track) => {
    setEditingId(track.id);
    setDraftTitle(track.title);
    setDraftArtist(track.artist);
    setDraftAlbum(track.album || '');
  };

  const saveEdit = async (trackId: string) => {
    await onUpdateMetadata(trackId, {
      title: draftTitle,
      artist: draftArtist,
      album: draftAlbum,
    });
    setEditingId(null);
  };

  const triggerRowCoverUpload = (trackId: string) => {
    targetCoverTrackIdRef.current = trackId;
    rowCoverInputRef.current?.click();
  };

  const handleRowCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const trackId = targetCoverTrackIdRef.current;
    if (file && trackId) {
      await onUploadCover(trackId, file);
    }
    targetCoverTrackIdRef.current = null;
  };

  return (
    <section className="px-4 pb-8 sm:px-6" aria-label="Track list">
      <input
        ref={rowCoverInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleRowCoverChange(e)}
      />

      {/* Toolbar */}
      <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-display text-base font-semibold text-white">
            {heading}
          </h2>
          <span className="font-mono text-xs tabular-nums text-zinc-400">
            {filteredTracks.length}
            {searchQuery ? ` of ${tracks.length}` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tracks.length > 0 && (
            <div className="relative flex-1 sm:w-60 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, artist, album..."
                aria-label="Search tracks"
                className="h-9 w-full rounded-lg border border-white/10 bg-zinc-900/90 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          <button
            type="button"
            onClick={onPickFiles}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.09] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Files</span>
          </button>

          <button
            type="button"
            onClick={onPickFolder}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.09] whitespace-nowrap shrink-0"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Folder</span>
          </button>

          {tracks.length > 0 &&
            (confirmClear ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onClearLibrary();
                    setConfirmClear(false);
                  }}
                  className="min-h-[36px] rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-500"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[36px] rounded-lg px-2 py-1 text-xs text-zinc-400 hover:bg-white/10"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="min-h-[36px] rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-100 whitespace-nowrap shrink-0"
              >
                Clear
              </button>
            ))}
        </div>
      </div>

      {/* Table Header */}
      {filteredTracks.length > 0 && (
        <div className="grid grid-cols-[24px_minmax(0,1fr)_auto] md:grid-cols-[32px_minmax(0,1.4fr)_minmax(0,1fr)_auto] items-center gap-3 border-b border-white/[0.07] px-3 py-2 text-xs font-medium text-zinc-400">
          <span className="text-center font-mono">#</span>
          <span>Title</span>
          <span className="hidden md:block">Album</span>
          <span className="flex items-center justify-end pr-1" aria-label="Duration">
            <Clock className="h-3.5 w-3.5" />
          </span>
        </div>
      )}

      {/* Track Rows */}
      {tracks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-5 py-10 text-center text-sm text-zinc-400">
          Your queue is empty. Drag and drop .mp3 files or folders anywhere on this window to start playing.
        </div>
      ) : filteredTracks.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-zinc-400">
          No tracks match &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <ul className="mt-1 space-y-0.5">
          {filteredTracks.map((track, idx) => {
            const isActive = track.id === activeTrackId;
            const isEditing = editingId === track.id;

            if (isEditing) {
              return (
                <li
                  key={track.id}
                  className="rounded-lg bg-white/[0.06] px-3 py-3"
                >
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      placeholder="Song title"
                      aria-label="Edit song title"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void saveEdit(track.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white focus:border-emerald-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={draftArtist}
                      onChange={(e) => setDraftArtist(e.target.value)}
                      placeholder="Artist / Band"
                      aria-label="Edit artist"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void saveEdit(track.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                    />
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={draftAlbum}
                        onChange={(e) => setDraftAlbum(e.target.value)}
                        placeholder="Album"
                        aria-label="Edit album"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void saveEdit(track.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="min-w-0 flex-1 rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void saveEdit(track.id)}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                        aria-label="Save changes"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
                        aria-label="Cancel editing"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            }

            return (
              <li
                key={track.id}
                className={`group grid grid-cols-[24px_minmax(0,1fr)_auto] md:grid-cols-[32px_minmax(0,1.4fr)_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-3 py-2 transition-colors ${
                  isActive
                    ? 'bg-white/[0.09]'
                    : 'hover:bg-white/[0.05]'
                }`}
              >
                {/* Index / Play state */}
                <button
                  type="button"
                  onClick={() => onSelectTrack(track.id)}
                  className="flex h-8 w-full items-center justify-center font-mono text-xs tabular-nums text-zinc-400 hover:text-white"
                  aria-label={`Play ${track.title}`}
                >
                  {isActive && isPlaying ? (
                    <Volume2 className="h-4 w-4 text-emerald-400" />
                  ) : isActive ? (
                    <Play className="h-3.5 w-3.5 fill-current text-emerald-400" />
                  ) : (
                    <>
                      <span className="group-hover:hidden">{idx + 1}</span>
                      <Play className="hidden h-3.5 w-3.5 fill-current text-white group-hover:block" />
                    </>
                  )}
                </button>

                {/* Cover + Title + Artist */}
                <button
                  type="button"
                  onClick={() => onSelectTrack(track.id)}
                  className="flex min-w-0 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-emerald-500 rounded-md"
                >
                  <TrackArtwork
                    coverDataUrl={track.coverDataUrl}
                    title={track.title}
                    artist={track.artist}
                    size="sm"
                    className="h-10 w-10 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-sm font-medium ${
                        isActive ? 'text-emerald-400' : 'text-zinc-100'
                      }`}
                    >
                      {track.title}
                    </p>
                    <p className="truncate text-xs text-zinc-400">
                      <span>{track.artist}</span>
                      {!track.hasPlayableAudio && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="text-amber-400">Re-select MP3</span>
                        </>
                      )}
                    </p>
                  </div>
                </button>

                {/* Album */}
                <div className="hidden md:block min-w-0 truncate text-xs text-zinc-400">
                  {track.album || 'Single'}
                </div>

                {/* Actions + Duration */}
                <div className="flex items-center justify-end gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditing(track)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-opacity hover:bg-white/10 hover:text-white"
                    title="Edit title & artist"
                    aria-label={`Edit metadata for ${track.title}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => triggerRowCoverUpload(track.id)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-opacity hover:bg-white/10 hover:text-white"
                    title="Set custom cover art"
                    aria-label={`Upload cover art for ${track.title}`}
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onRemoveTrack(track.id)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-opacity hover:bg-red-500/15 hover:text-red-400"
                    title="Remove from queue"
                    aria-label={`Remove ${track.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>

                  <span className="ml-1.5 w-11 text-right font-mono text-xs tabular-nums text-zinc-400">
                    {formatTime(track.duration)}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
