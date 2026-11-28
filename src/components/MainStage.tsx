import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  FolderOpen,
  HardDrive,
  ImagePlus,
  Menu,
  MessageSquareText,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Shuffle,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import type { ImportProgress } from '../hooks/useMusicLibrary';
import type { StorageStats, Track } from '../types/music';
import { getArtworkSeedVisuals } from '../utils/coverArtLookup';
import { formatTime } from '../utils/filenameParser';
import { PWAInstallButton } from './PWAInstallButton';
import type { SidebarTab } from './Sidebar';
import { TrackArtwork } from './TrackArtwork';
import { TrackList } from './TrackList';

interface MainStageProps {
  tracks: Track[];
  displayedTracks: Track[];
  activeView: SidebarTab;
  activeTrack: Track | null;
  activeTrackId: string | null;
  isPlaying: boolean;
  isShuffled: boolean;
  showLyrics: boolean;
  isOnline: boolean;
  isHydrating: boolean;
  importProgress: ImportProgress | null;
  dropMessage: string | null;
  playbackError: string | null;
  storageStats: StorageStats;
  onOpenMobileSidebar: () => void;
  onSelectTrack: (trackId: string) => void;
  onTogglePlayPause: () => void;
  onToggleShuffle: () => void;
  onToggleLyrics: () => void;
  onUpdateMetadata: (
    trackId: string,
    updates: { title: string; artist: string; album: string }
  ) => Promise<void>;
  onUploadCover: (trackId: string, file: File) => Promise<void>;
  onRefreshCover: (trackId: string) => Promise<void>;
  onRemoveTrack: (trackId: string) => void;
  onClearLibrary: () => void;
  onPickFiles: () => void;
  onPickFolder: () => void;
}

export const MainStage: React.FC<MainStageProps> = ({
  tracks,
  displayedTracks,
  activeView,
  activeTrack,
  activeTrackId,
  isPlaying,
  isShuffled,
  showLyrics,
  isOnline,
  isHydrating,
  importProgress,
  dropMessage,
  playbackError,
  storageStats,
  onOpenMobileSidebar,
  onSelectTrack,
  onTogglePlayPause,
  onToggleShuffle,
  onToggleLyrics,
  onUpdateMetadata,
  onUploadCover,
  onRefreshCover,
  onRemoveTrack,
  onClearLibrary,
  onPickFiles,
  onPickFolder,
}) => {
  const [isEditingHeroMeta, setIsEditingHeroMeta] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editAlbum, setEditAlbum] = useState('');
  const [isRefreshingCover, setIsRefreshingCover] = useState(false);

  const heroCoverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setIsEditingHeroMeta(false);
    if (activeTrack) {
      setEditTitle(activeTrack.title);
      setEditArtist(activeTrack.artist);
      setEditAlbum(activeTrack.album || '');
    }
  }, [activeTrack?.id, activeTrack?.title, activeTrack?.artist, activeTrack?.album]);

  const ambientTint = useMemo(() => {
    if (!activeTrack) return '#1f2937';
    const { palette } = getArtworkSeedVisuals(activeTrack.artist, activeTrack.title);
    return palette[1];
  }, [activeTrack]);

  const totalDuration = useMemo(
    () => tracks.reduce((acc, t) => acc + (t.duration || 0), 0),
    [tracks]
  );

  const handleSaveHeroMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrack) return;
    await onUpdateMetadata(activeTrack.id, {
      title: editTitle,
      artist: editArtist,
      album: editAlbum,
    });
    setIsEditingHeroMeta(false);
  };

  const handleHeroCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file && activeTrack) {
      await onUploadCover(activeTrack.id, file);
    }
  };

  const handleRefreshCover = async () => {
    if (!activeTrack || isRefreshingCover) return;
    setIsRefreshingCover(true);
    try {
      await onRefreshCover(activeTrack.id);
    } finally {
      setIsRefreshingCover(false);
    }
  };

  const activeStorageNotice = activeTrack?.storageNotice || storageStats.warningMessage;

  return (
    <main className="flex min-w-0 flex-1 flex-col rounded-xl border border-white/[0.06] bg-[#121214] overflow-hidden">
      <input
        ref={heroCoverInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleHeroCoverChange(e)}
      />

      {/* Mobile Compact Header */}
      <header className="flex lg:hidden items-center justify-between gap-2 border-b border-white/[0.06] bg-[#121214]/95 px-3.5 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/10 hover:text-white shrink-0"
            aria-label="Open library menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <img src="/icon.svg" alt="" className="h-6 w-6 rounded shrink-0" />
          <span className="font-display text-base font-bold tracking-tight text-white truncate">
            Sonora
          </span>
          {!isOnline && (
            <WifiOff className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-label="Offline" />
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={onPickFiles}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add MP3s</span>
          </button>
        </div>
      </header>

      {/* Scrollable Stage */}
      <div className="sonora-scroll flex-1 overflow-y-auto">
        {/* Ambient Stage Header */}
        <div
          className="relative px-4 pt-5 pb-6 sm:px-6 sm:pt-7"
          style={{
            background: `linear-gradient(180deg, ${ambientTint}38 0%, rgba(18,18,20,0.92) 78%, #121214 100%)`,
          }}
        >
          {/* Status / Progress / Storage Notices */}
          {(importProgress || dropMessage || activeStorageNotice || playbackError) && (
            <div className="mb-4 space-y-2">
              {importProgress && (
                <div className="flex items-center justify-between rounded-lg border border-white/10 bg-black/40 px-3.5 py-2 text-xs text-zinc-200">
                  <span>Importing MP3 tracks and reading ID3 tags...</span>
                  <span className="font-mono tabular-nums font-medium text-emerald-400">
                    {importProgress.processed} / {importProgress.total}
                  </span>
                </div>
              )}

              {dropMessage && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-950/50 px-3.5 py-2 text-xs text-amber-200">
                  {dropMessage}
                </div>
              )}

              {playbackError && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-950/50 px-3.5 py-2 text-xs text-amber-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>{playbackError}</span>
                </div>
              )}

              {activeStorageNotice && !importProgress && (
                <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/35 px-3.5 py-2 text-xs text-zinc-300">
                  <HardDrive className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>{activeStorageNotice}</span>
                </div>
              )}
            </div>
          )}

          {isHydrating ? (
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
              <div className="h-40 w-40 animate-pulse rounded-xl bg-zinc-800 shrink-0" />
              <div className="flex-1 space-y-3">
                <div className="h-4 w-24 animate-pulse rounded bg-zinc-800" />
                <div className="h-8 w-2/3 animate-pulse rounded bg-zinc-800" />
                <div className="h-4 w-1/3 animate-pulse rounded bg-zinc-800" />
              </div>
            </div>
          ) : !activeTrack && tracks.length === 0 ? (
            /* Empty Welcome Stage */
            <div className="py-6 text-center sm:py-10">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/[0.08] text-emerald-400">
                <Music2 className="h-7 w-7" />
              </div>
              <h1 className="mt-4 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
                Your local MP3 collection, ready offline
              </h1>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-zinc-300">
                Select MP3 files or an entire folder, or drag and drop them anywhere. ID3 tags, artwork, and lyrics are parsed and persisted locally.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onPickFiles}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 transition-transform hover:scale-[1.02] hover:bg-emerald-400 active:scale-[0.98]"
                >
                  <Upload className="h-4 w-4" />
                  <span>Select MP3 Files</span>
                </button>
                <button
                  type="button"
                  onClick={onPickFolder}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/[0.12]"
                >
                  <FolderOpen className="h-4 w-4" />
                  <span>Select Music Folder</span>
                </button>
              </div>
            </div>
          ) : activeTrack ? (
            /* Populated Active Stage Header */
            <div>
              <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
                {/* Cover Art */}
                <div className="group relative mx-auto h-40 w-40 shrink-0 sm:mx-0 sm:h-44 sm:w-44">
                  <TrackArtwork
                    coverDataUrl={activeTrack.coverDataUrl}
                    title={activeTrack.title}
                    artist={activeTrack.artist}
                    size="lg"
                    isPlaying={isPlaying}
                    className="h-full w-full shadow-2xl ring-1 ring-white/10"
                  />

                  <div className="absolute bottom-2 right-2 flex items-center gap-1.5 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity duration-150">
                    <button
                      type="button"
                      onClick={() => heroCoverInputRef.current?.click()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-black/80 px-2.5 text-xs font-medium text-white backdrop-blur-sm hover:bg-black"
                      title="Upload custom cover image"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>Art</span>
                    </button>
                    {isOnline && (
                      <button
                        type="button"
                        onClick={() => void handleRefreshCover()}
                        disabled={isRefreshingCover}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-black/80 text-white backdrop-blur-sm hover:bg-black disabled:opacity-50"
                        title="Look up cover art online"
                        aria-label="Look up cover art online"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${isRefreshingCover ? 'animate-spin' : ''}`}
                        />
                      </button>
                    )}
                  </div>
                </div>

                {/* Track Info / Inline Editor */}
                <div className="min-w-0 flex-1">
                  {isEditingHeroMeta ? (
                    <form onSubmit={(e) => void handleSaveHeroMeta(e)} className="space-y-2.5 max-w-xl">
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-300">
                          Song Title
                        </label>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          required
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setIsEditingHeroMeta(false);
                          }}
                          className="mt-1 w-full rounded-lg border border-white/15 bg-zinc-900/90 px-3 py-1.5 text-sm font-medium text-white focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-300">
                            Artist / Band
                          </label>
                          <input
                            type="text"
                            value={editArtist}
                            onChange={(e) => setEditArtist(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setIsEditingHeroMeta(false);
                            }}
                            className="mt-1 w-full rounded-lg border border-white/15 bg-zinc-900/90 px-3 py-1.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-300">
                            Album
                          </label>
                          <input
                            type="text"
                            value={editAlbum}
                            onChange={(e) => setEditAlbum(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setIsEditingHeroMeta(false);
                            }}
                            className="mt-1 w-full rounded-lg border border-white/15 bg-zinc-900/90 px-3 py-1.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="submit"
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsEditingHeroMeta(false)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/10"
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <p className="text-xs font-medium text-zinc-300">
                        {activeView === 'queue' ? 'Up Next Queue' : 'Local Library'} · {tracks.length}{' '}
                        {tracks.length === 1 ? 'track' : 'tracks'} · {formatTime(totalDuration)}
                      </p>
                      <div className="mt-1.5 flex items-start gap-2.5">
                        <h1 className="min-w-0 truncate font-display text-2xl sm:text-3xl xl:text-4xl font-bold tracking-tight text-white">
                          {activeTrack.title}
                        </h1>
                        <button
                          type="button"
                          onClick={() => setIsEditingHeroMeta(true)}
                          className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
                          title="Edit song title and artist"
                          aria-label="Edit active track metadata"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-200">
                        <span className="font-semibold text-white">{activeTrack.artist}</span>
                        {activeTrack.album && (
                          <>
                            <span aria-hidden="true" className="text-zinc-500">·</span>
                            <span className="text-zinc-300">{activeTrack.album}</span>
                          </>
                        )}
                        <span aria-hidden="true" className="text-zinc-500">·</span>
                        <span className="text-xs text-zinc-400">
                          {activeTrack.coverSource === 'custom'
                            ? 'Custom cover'
                            : activeTrack.coverSource === 'embedded'
                              ? 'Embedded ID3 art'
                              : activeTrack.coverSource === 'online'
                                ? 'Online artwork'
                                : 'Generated artwork'}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Stage Quick Action Bar */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onTogglePlayPause}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-zinc-950 shadow-lg transition-transform hover:scale-105 hover:bg-emerald-400 active:scale-95"
                >
                  {isPlaying ? (
                    <Pause className="h-5 w-5 fill-current" />
                  ) : (
                    <Play className="h-5 w-5 translate-x-0.5 fill-current" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onToggleShuffle}
                  aria-pressed={isShuffled}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                    isShuffled
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/15 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.1]'
                  }`}
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>{isShuffled ? 'Shuffle On' : 'Shuffle'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleLyrics}
                  aria-expanded={showLyrics}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                    showLyrics
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/15 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.1]'
                  }`}
                >
                  <MessageSquareText className="h-3.5 w-3.5" />
                  <span>Lyrics</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Interactive Track List / Queue */}
        <TrackList
          tracks={displayedTracks}
          activeTrackId={activeTrackId}
          isPlaying={isPlaying}
          heading={activeView === 'queue' ? 'Up Next Queue' : 'All Local Tracks'}
          onSelectTrack={onSelectTrack}
          onRemoveTrack={onRemoveTrack}
          onClearLibrary={onClearLibrary}
          onUpdateMetadata={onUpdateMetadata}
          onUploadCover={onUploadCover}
          onPickFiles={onPickFiles}
          onPickFolder={onPickFolder}
        />
      </div>
    </main>
  );
};
