import React from 'react';
import {
  Disc3,
  FolderOpen,
  HardDrive,
  Library,
  ListMusic,
  Plus,
  WifiOff,
  X,
} from 'lucide-react';
import type { StorageStats, Track } from '../types/music';
import { formatBytes, formatTime } from '../utils/filenameParser';
import { PWAInstallButton } from './PWAInstallButton';
import { TrackArtwork } from './TrackArtwork';

export type SidebarTab = 'library' | 'queue';

interface SidebarProps {
  tracks: Track[];
  activeTrackId: string | null;
  totalDuration: number;
  isOnline: boolean;
  storageStats: StorageStats;
  activeView: SidebarTab;
  onChangeView: (view: SidebarTab) => void;
  onSelectTrack: (trackId: string) => void;
  onPickFiles: () => void;
  onPickFolder: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  tracks,
  activeTrackId,
  totalDuration,
  isOnline,
  storageStats,
  activeView,
  onChangeView,
  onSelectTrack,
  onPickFiles,
  onPickFolder,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const storagePercent =
    storageStats.usageBytes !== null && storageStats.quotaBytes
      ? Math.min(100, Math.round((storageStats.usageBytes / storageStats.quotaBytes) * 100))
      : 0;

  const content = (
    <div className="flex h-full flex-col gap-2">
      {/* Top Navigation & Brand Card */}
      <div className="rounded-xl border border-white/[0.06] bg-[#121214] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icon.svg"
              alt="Sonora logo"
              className="h-7 w-7 rounded-md shrink-0"
            />
            <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
              Sonora
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400 whitespace-nowrap">
                <WifiOff className="h-3.5 w-3.5" />
                Offline
              </span>
            )}
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white lg:hidden"
                aria-label="Close sidebar"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <nav className="mt-4 space-y-1" aria-label="Workspace navigation">
          <button
            type="button"
            onClick={() => {
              onChangeView('library');
              onCloseMobile?.();
            }}
            className={`flex w-full min-h-[40px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              activeView === 'library'
                ? 'bg-white/[0.09] text-white'
                : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
            }`}
          >
            <Library className="h-4 w-4 shrink-0" />
            <span>Library</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onChangeView('queue');
              onCloseMobile?.();
            }}
            className={`flex w-full min-h-[40px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              activeView === 'queue'
                ? 'bg-white/[0.09] text-white'
                : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
            }`}
          >
            <ListMusic className="h-4 w-4 shrink-0" />
            <span>Up Next Queue</span>
          </button>
        </nav>
      </div>

      {/* Quick Actions & Library Panel */}
      <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-white/[0.06] bg-[#121214] overflow-hidden">
        <div className="border-b border-white/[0.06] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-zinc-100">
              Your Music
            </h2>
            <span className="font-mono text-xs tabular-nums text-zinc-400">
              {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}
              {tracks.length > 0 ? ` · ${formatTime(totalDuration)}` : ''}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onPickFiles();
                onCloseMobile?.();
              }}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>Add MP3s</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onPickFolder();
                onCloseMobile?.();
              }}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-zinc-800/80 px-3 py-2 text-xs font-medium text-zinc-100 transition-colors hover:bg-zinc-700 whitespace-nowrap"
            >
              <FolderOpen className="h-3.5 w-3.5 shrink-0" />
              <span>Folder</span>
            </button>
          </div>

          <PWAInstallButton variant="sidebar" />
        </div>

        {/* Compact Quick-Jump Track List */}
        <div className="sonora-scroll flex-1 overflow-y-auto p-2">
          {tracks.length === 0 ? (
            <div className="flex h-full min-h-[140px] flex-col items-center justify-center px-4 text-center">
              <Disc3 className="h-7 w-7 text-zinc-600" />
              <p className="mt-2.5 text-xs font-medium text-zinc-300">
                No local tracks yet
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                Pick MP3 files, a folder, or drop audio anywhere on the window.
              </p>
            </div>
          ) : (
            <ul className="space-y-0.5">
              {tracks.map((track) => {
                const isActive = track.id === activeTrackId;
                return (
                  <li key={track.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTrack(track.id);
                        onCloseMobile?.();
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                        isActive
                          ? 'bg-white/[0.1] text-emerald-400'
                          : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      <TrackArtwork
                        coverDataUrl={track.coverDataUrl}
                        title={track.title}
                        artist={track.artist}
                        size="sm"
                        className="h-9 w-9 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium">
                          {track.title}
                        </p>
                        <p className="truncate text-[11px] text-zinc-400">
                          {track.artist}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Local Storage Footer */}
        <div className="border-t border-white/[0.06] bg-black/20 px-4 py-3">
          <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-300">
              <HardDrive className="h-3.5 w-3.5 text-zinc-400" />
              IndexedDB Cache
            </span>
            <span className="font-mono tabular-nums">
              {storageStats.usageBytes !== null
                ? formatBytes(storageStats.usageBytes)
                : 'Ready'}
            </span>
          </div>
          {storageStats.quotaBytes && storageStats.usageBytes !== null && (
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${Math.max(2, storagePercent)}%` }}
              />
            </div>
          )}
          <p className="mt-1.5 text-[11px] text-zinc-500">
            {storageStats.persistedAudioCount}/{storageStats.metadataCount} tracks cached offline
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:flex lg:w-64 xl:w-72 shrink-0 flex-col"
        aria-label="Library sidebar"
      >
        {content}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw] p-2 bg-[#09090B]">
            {content}
          </div>
        </div>
      )}
    </>
  );
};
