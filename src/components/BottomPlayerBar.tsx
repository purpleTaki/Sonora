import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ImagePlus,
  ListMusic,
  MessageSquareText,
  Pause,
  Pencil,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { RepeatMode, Track } from '../types/music';
import { formatTime } from '../utils/filenameParser';
import { TrackArtwork } from './TrackArtwork';

interface BottomPlayerBarProps {
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isShuffled: boolean;
  repeatMode: RepeatMode;
  showLyrics: boolean;
  isQueueView: boolean;
  onTogglePlayPause: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLyrics: () => void;
  onToggleQueueView: () => void;
  onUpdateMetadata: (
    trackId: string,
    updates: { title: string; artist: string; album: string }
  ) => Promise<void>;
  onUploadCover: (trackId: string, file: File) => Promise<void>;
}

export const BottomPlayerBar: React.FC<BottomPlayerBarProps> = ({
  track,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  isShuffled,
  repeatMode,
  showLyrics,
  isQueueView,
  onTogglePlayPause,
  onPrevious,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLyrics,
  onToggleQueueView,
  onUpdateMetadata,
  onUploadCover,
}) => {
  const [showQuickEdit, setShowQuickEdit] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftArtist, setDraftArtist] = useState('');
  const [draftAlbum, setDraftAlbum] = useState('');
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setShowQuickEdit(false);
    if (track) {
      setDraftTitle(track.title);
      setDraftArtist(track.artist);
      setDraftAlbum(track.album || '');
    }
  }, [track?.id, track?.title, track?.artist, track?.album]);

  const effectiveDuration = duration > 0 ? duration : track?.duration || 0;
  const progressPercent =
    effectiveDuration > 0
      ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100))
      : 0;

  const handleSaveQuickEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!track) return;
    await onUpdateMetadata(track.id, {
      title: draftTitle,
      artist: draftArtist,
      album: draftAlbum,
    });
    setShowQuickEdit(false);
  };

  const handleCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file && track) {
      await onUploadCover(track.id, file);
    }
  };

  return (
    <footer
      className="relative shrink-0 border-t border-white/[0.08] bg-[#09090B]/95 backdrop-blur-md"
      aria-label="Persistent playback bar"
    >
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleCoverChange(e)}
      />

      {/* Quick Inline Metadata Popover */}
      {track && showQuickEdit && (
        <div className="absolute bottom-full left-3 z-40 mb-2 w-[calc(100vw-1.5rem)] max-w-sm rounded-xl border border-white/10 bg-[#18181B] p-4 shadow-2xl">
          <div className="flex items-center justify-between gap-2 pb-2">
            <h3 className="font-display text-xs font-semibold text-white">
              Edit Track Info
            </h3>
            <button
              type="button"
              onClick={() => setShowQuickEdit(false)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-white"
              aria-label="Close quick edit"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <form onSubmit={(e) => void handleSaveQuickEdit(e)} className="space-y-2.5">
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder="Song title"
              required
              autoFocus
              className="w-full rounded-lg border border-white/15 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white focus:border-emerald-500 focus:outline-none"
            />
            <input
              type="text"
              value={draftArtist}
              onChange={(e) => setDraftArtist(e.target.value)}
              placeholder="Artist / Band"
              className="w-full rounded-lg border border-white/15 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
            <input
              type="text"
              value={draftAlbum}
              onChange={(e) => setDraftAlbum(e.target.value)}
              placeholder="Album"
              className="w-full rounded-lg border border-white/15 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-white/10"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                <span>Change Cover</span>
              </button>
              <button
                type="submit"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-1 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Save</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile Thin Top Progress Strip */}
      <div className="md:hidden px-3 pt-1.5">
        <input
          type="range"
          min={0}
          max={effectiveDuration || 1}
          step={0.1}
          value={Math.min(currentTime, effectiveDuration || 1)}
          disabled={!track || !track.hasPlayableAudio}
          onChange={(e) => onSeek(Number.parseFloat(e.target.value))}
          aria-label="Seek track position"
          className="sonora-slider block w-full disabled:opacity-35"
          style={{
            background: `linear-gradient(to right, #22c55e ${progressPercent}%, rgba(255, 255, 255, 0.16) ${progressPercent}%)`,
            height: '4px',
            borderRadius: '9999px',
          }}
        />
      </div>

      {/* Main 3-Zone Bar */}
      <div className="mx-auto grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(200px,1fr)_minmax(320px,1.5fr)_minmax(200px,1fr)] items-center gap-3 px-3 py-2.5 sm:px-4">
        {/* Left: Cover + Editable Title & Artist */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            disabled={!track}
            onClick={() => track && coverInputRef.current?.click()}
            className="group relative h-11 w-11 sm:h-12 sm:w-12 shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-emerald-500 disabled:opacity-50"
            title={track ? 'Click to upload custom cover art' : 'No track loaded'}
          >
            <TrackArtwork
              coverDataUrl={track?.coverDataUrl || null}
              title={track?.title || 'Sonora'}
              artist={track?.artist || 'Local MP3'}
              size="sm"
              className="h-full w-full"
            />
            {track && (
              <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
                <ImagePlus className="h-4 w-4 text-white" />
              </span>
            )}
          </button>

          <div className="min-w-0 flex-1">
            {track ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowQuickEdit((prev) => !prev)}
                  className="min-w-0 text-left group"
                  title="Click to edit title and artist"
                >
                  <p className="truncate text-sm font-medium text-white group-hover:underline">
                    {track.title}
                  </p>
                  <p className="truncate text-xs text-zinc-400">
                    {track.artist}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setShowQuickEdit((prev) => !prev)}
                  className="hidden sm:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-white"
                  aria-label="Edit current track metadata"
                  title="Edit title & artist"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div>
                <p className="truncate text-sm font-medium text-zinc-300">
                  No track selected
                </p>
                <p className="truncate text-xs text-zinc-500">
                  Add MP3 files to start listening
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Center: Transport + Seek Bar */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-1 sm:gap-2.5">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-pressed={isShuffled}
              aria-label="Toggle shuffle"
              title={isShuffled ? 'Shuffle on' : 'Shuffle off'}
              className={`hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                isShuffled
                  ? 'text-emerald-400 hover:bg-white/10'
                  : 'text-zinc-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Shuffle className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onPrevious}
              disabled={!track}
              aria-label="Previous track"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlayPause}
              disabled={!track}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-zinc-950 shadow-sm transition-transform hover:scale-105 active:scale-95 disabled:opacity-35"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 translate-x-0.5 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={!track}
              aria-label="Next track"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeatMode}`}
              title={`Repeat: ${repeatMode}`}
              className={`hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                repeatMode !== 'off'
                  ? 'text-emerald-400 hover:bg-white/10'
                  : 'text-zinc-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="h-4 w-4" />
              ) : (
                <Repeat className="h-4 w-4" />
              )}
            </button>

            {/* Mobile quick lyrics toggle right beside controls */}
            <button
              type="button"
              onClick={onToggleLyrics}
              aria-expanded={showLyrics}
              aria-label="Toggle lyrics"
              className={`inline-flex md:hidden h-10 w-10 items-center justify-center rounded-full transition-colors ${
                showLyrics
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'text-zinc-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              <MessageSquareText className="h-4 w-4" />
            </button>
          </div>

          {/* Desktop Seek Row */}
          <div className="hidden md:flex w-full max-w-xl items-center gap-2.5">
            <span className="w-10 text-right font-mono text-[11px] tabular-nums text-zinc-400">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={effectiveDuration || 1}
              step={0.1}
              value={Math.min(currentTime, effectiveDuration || 1)}
              disabled={!track || !track.hasPlayableAudio}
              onChange={(e) => onSeek(Number.parseFloat(e.target.value))}
              aria-label="Seek track position"
              className="sonora-slider flex-1 disabled:opacity-35"
              style={{
                background: `linear-gradient(to right, #22c55e ${progressPercent}%, rgba(255, 255, 255, 0.16) ${progressPercent}%)`,
                height: '4px',
                borderRadius: '9999px',
              }}
            />
            <span className="w-10 font-mono text-[11px] tabular-nums text-zinc-400">
              {formatTime(effectiveDuration)}
            </span>
          </div>
        </div>

        {/* Right: Lyrics, Queue, Volume */}
        <div className="hidden md:flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={onToggleLyrics}
            aria-expanded={showLyrics}
            aria-label="Toggle lyrics"
            title="Lyrics (L)"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
              showLyrics
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'text-zinc-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            <MessageSquareText className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleQueueView}
            aria-pressed={isQueueView}
            aria-label="Toggle up next queue"
            title="Queue / Library"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
              isQueueView
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'text-zinc-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            <ListMusic className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            {isMuted || volume === 0 ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={isMuted ? 0 : volume}
            onChange={(e) => onVolumeChange(Number.parseFloat(e.target.value))}
            aria-label="Volume"
            className="sonora-slider w-24"
            style={{
              background: `linear-gradient(to right, #22c55e ${(isMuted ? 0 : volume) * 100}%, rgba(255, 255, 255, 0.16) ${(isMuted ? 0 : volume) * 100}%)`,
              height: '4px',
              borderRadius: '9999px',
            }}
          />
        </div>
      </div>
    </footer>
  );
};
