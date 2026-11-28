import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Edit3, RefreshCw, WifiOff, X } from 'lucide-react';
import type { LyricsStatus, Track } from '../types/music';

interface LyricsPanelProps {
  track: Track | null;
  status: LyricsStatus;
  currentTime: number;
  isOnline: boolean;
  onSeek: (time: number) => void;
  onRefreshLyrics: (trackId: string) => void;
  onSaveManualLyrics: (trackId: string, text: string) => Promise<void>;
  onClose: () => void;
}

export const LyricsPanel: React.FC<LyricsPanelProps> = ({
  track,
  status,
  currentTime,
  isOnline,
  onSeek,
  onRefreshLyrics,
  onSaveManualLyrics,
  onClose,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setIsEditing(false);
    setDraft(track?.lyrics?.plain || '');
  }, [track?.id, track?.lyrics?.plain]);

  const activeSyncedIndex = useMemo(() => {
    const synced = track?.lyrics?.synced;
    if (!synced || synced.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < synced.length; i++) {
      if (currentTime >= synced[i].time - 0.15) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [track?.lyrics?.synced, currentTime]);

  useEffect(() => {
    if (activeSyncedIndex >= 0 && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        block: 'center',
        behavior: 'smooth',
      });
    }
  }, [activeSyncedIndex]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!track) return;
    await onSaveManualLyrics(track.id, draft);
    setIsEditing(false);
  };

  return (
    <aside
      className="flex h-full flex-col rounded-xl border border-white/[0.06] bg-[#121214] overflow-hidden"
      aria-label="Track lyrics"
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-white">
            Lyrics
          </h2>
          {track && (
            <p className="truncate text-xs text-zinc-400">
              {track.title} · {track.artist}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {track && (
            <>
              <button
                type="button"
                onClick={() => onRefreshLyrics(track.id)}
                disabled={status === 'loading'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white disabled:opacity-40"
                aria-label="Search lyrics again"
                title="Refresh lyrics lookup"
              >
                <RefreshCw className={`h-4 w-4 ${status === 'loading' ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft(track.lyrics?.plain || '');
                  setIsEditing((prev) => !prev);
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white"
                aria-label="Edit lyrics manually"
                title="Edit or paste lyrics"
              >
                <Edit3 className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white"
            aria-label="Close lyrics panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="sonora-scroll flex-1 overflow-y-auto px-4 py-4">
        {!track ? (
          <div className="flex h-full min-h-[200px] items-center justify-center text-center text-sm text-zinc-400">
            Select a track to view lyrics.
          </div>
        ) : isEditing ? (
          <form onSubmit={(e) => void handleSave(e)} className="flex h-full flex-col gap-3">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Paste plain lyrics or [mm:ss.xx] synced LRC lyrics here..."
              className="min-h-[220px] flex-1 w-full resize-none rounded-xl border border-white/10 bg-zinc-900 p-3 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[38px] rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                Save Lyrics
              </button>
            </div>
          </form>
        ) : status === 'loading' ? (
          <div className="space-y-3 py-4" aria-busy="true" aria-label="Loading lyrics">
            <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-800" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-zinc-800" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-zinc-800" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-zinc-800" />
            <div className="h-4 w-3/5 animate-pulse rounded bg-zinc-800" />
          </div>
        ) : track.lyrics?.synced && track.lyrics.synced.length > 0 ? (
          <div className="space-y-1.5 pb-6">
            {track.lyrics.synced.map((line, idx) => {
              const isActive = idx === activeSyncedIndex;
              return (
                <button
                  key={`${line.time}-${idx}`}
                  ref={isActive ? activeLineRef : undefined}
                  type="button"
                  onClick={() => onSeek(line.time)}
                  className={`block w-full rounded-lg px-2.5 py-2 text-left text-sm leading-relaxed transition-colors ${
                    isActive
                      ? 'bg-emerald-500/15 font-semibold text-white'
                      : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                  }`}
                >
                  {line.text}
                </button>
              );
            })}
          </div>
        ) : track.lyrics?.plain ? (
          <div className="whitespace-pre-wrap text-sm leading-7 text-zinc-200 pb-6">
            {track.lyrics.plain}
          </div>
        ) : status === 'offline' || (!isOnline && !track.lyrics) ? (
          <div className="flex min-h-[220px] flex-col items-center justify-center px-4 text-center">
            <WifiOff className="h-6 w-6 text-zinc-500" />
            <p className="mt-3 text-sm font-medium text-zinc-200">
              You&apos;re currently offline
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-400">
              Online lyrics lookup requires a connection. Cached and embedded ID3 lyrics remain available offline.
            </p>
          </div>
        ) : (
          <div className="flex min-h-[220px] flex-col items-center justify-center px-4 text-center">
            <p className="text-sm font-medium text-zinc-200">
              {status === 'error'
                ? 'Could not reach the lyrics service right now.'
                : 'No lyrics found for this track.'}
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-400">
              If the filename had extra tags, edit the song title or artist and search again, or paste lyrics manually.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onRefreshLyrics(track.id)}
                className="min-h-[38px] rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
              >
                Retry Search
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="min-h-[38px] rounded-full bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                Add Lyrics
              </button>
            </div>
          </div>
        )}
      </div>

      {track?.lyrics && !isEditing && (
        <div className="border-t border-white/[0.06] bg-black/20 px-4 py-2.5 text-[11px] text-zinc-400">
          Source: {track.lyrics.source === 'embedded' ? 'Embedded ID3 tag' : track.lyrics.source}
          {track.lyrics.synced ? ' · Synced (tap any line to seek)' : ''}
        </div>
      )}
    </aside>
  );
};
