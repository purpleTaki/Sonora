import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { BottomPlayerBar } from './components/BottomPlayerBar';
import { LyricsPanel } from './components/LyricsPanel';
import { MainStage } from './components/MainStage';
import { Sidebar, type SidebarTab } from './components/Sidebar';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { useMusicLibrary } from './hooks/useMusicLibrary';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  extractMp3FilesFromDataTransfer,
  extractMp3FilesFromFileList,
} from './utils/fileScanner';

export default function App() {
  const isOnline = useOnlineStatus();

  const {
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
  } = useMusicLibrary();

  const {
    activeTrack,
    activeTrackId,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isShuffled,
    repeatMode,
    queueIds,
    playbackError,
    playTrack,
    togglePlayPause,
    nextTrack,
    previousTrack,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
  } = useAudioPlayer(tracks);

  const [activeView, setActiveView] = useState<SidebarTab>('library');
  const [showLyrics, setShowLyrics] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dropMessage, setDropMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const dragCounterRef = useRef(0);

  // Set webkitdirectory on folder input safely
  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.setAttribute('webkitdirectory', '');
      folderInputRef.current.setAttribute('directory', '');
    }
  }, []);

  // Fetch lyrics automatically when panel is open and active track changes
  useEffect(() => {
    if (showLyrics && activeTrackId) {
      void fetchLyricsForTrack(activeTrackId);
    }
  }, [showLyrics, activeTrackId, fetchLyricsForTrack]);

  // Retry lyrics automatically if user comes back online while panel is open
  useEffect(() => {
    if (isOnline && showLyrics && activeTrackId && lyricsStatusMap[activeTrackId] === 'offline') {
      void fetchLyricsForTrack(activeTrackId, true);
    }
  }, [isOnline, showLyrics, activeTrackId, lyricsStatusMap, fetchLyricsForTrack]);

  const handleImportedFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) {
        setDropMessage('No .mp3 files were found in your selection.');
        window.setTimeout(() => setDropMessage(null), 4000);
        return;
      }
      setDropMessage(null);
      const added = await importFiles(files);
      if (!activeTrackId && added.length > 0) {
        const firstPlayable = added.find((t) => t.hasPlayableAudio);
        if (firstPlayable) {
          void playTrack(firstPlayable.id);
        }
      }
    },
    [importFiles, activeTrackId, playTrack]
  );

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = extractMp3FilesFromFileList(e.target.files);
    e.target.value = '';
    await handleImportedFiles(files);
  };

  // Drag & Drop handlers on root container
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (e.dataTransfer.types.includes('Files')) {
      setIsDragging(true);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragging(false);
    const files = await extractMp3FilesFromDataTransfer(e.dataTransfer);
    await handleImportedFiles(files);
  };

  // Global keyboard shortcuts (ignored when typing in form inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlayPause();
      } else if (e.code === 'ArrowRight' && activeTrack) {
        e.preventDefault();
        seek(currentTime + 5);
      } else if (e.code === 'ArrowLeft' && activeTrack) {
        e.preventDefault();
        seek(Math.max(0, currentTime - 5));
      } else if (e.key.toLowerCase() === 'l' && activeTrack) {
        setShowLyrics((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlayPause, activeTrack, seek, currentTime]);

  const totalDuration = useMemo(
    () => tracks.reduce((acc, t) => acc + (t.duration || 0), 0),
    [tracks]
  );

  // Order tracks according to active queue when viewing 'queue'
  const displayedTracks = useMemo(() => {
    if (activeView !== 'queue' || queueIds.length === 0) {
      return tracks;
    }
    const trackMap = new Map(tracks.map((t) => [t.id, t]));
    const ordered = queueIds
      .map((id) => trackMap.get(id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
    const orderedIds = new Set(ordered.map((t) => t.id));
    const unplayable = tracks.filter((t) => !orderedIds.has(t.id));
    return [...ordered, ...unplayable];
  }, [activeView, tracks, queueIds]);

  return (
    <div
      className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#09090B] text-zinc-100"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => void handleDrop(e)}
    >
      {/* Hidden File & Folder Pickers */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,audio/mpeg"
        multiple
        className="hidden"
        onChange={(e) => void handleFileInputChange(e)}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => void handleFileInputChange(e)}
      />

      {/* Full-Window Drag Overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-xs">
          <div className="flex max-w-md flex-col items-center rounded-2xl border-2 border-dashed border-emerald-500 bg-[#18181B] px-10 py-12 text-center shadow-2xl">
            <Upload className="h-10 w-10 text-emerald-400" />
            <p className="mt-4 font-display text-lg font-semibold text-white">
              Drop MP3 files or folders
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              All MP3s inside folders will be scanned and parsed locally.
            </p>
          </div>
        </div>
      )}

      {/* Main 3-Pane Workspace Row */}
      <div className="relative flex min-h-0 flex-1 gap-2 p-2 pb-1.5 overflow-hidden">
        <Sidebar
          tracks={tracks}
          activeTrackId={activeTrackId}
          totalDuration={totalDuration}
          isOnline={isOnline}
          storageStats={storageStats}
          activeView={activeView}
          onChangeView={setActiveView}
          onSelectTrack={(id) => void playTrack(id)}
          onPickFiles={() => fileInputRef.current?.click()}
          onPickFolder={() => folderInputRef.current?.click()}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <MainStage
          tracks={tracks}
          displayedTracks={displayedTracks}
          activeView={activeView}
          activeTrack={activeTrack}
          activeTrackId={activeTrackId}
          isPlaying={isPlaying}
          isShuffled={isShuffled}
          showLyrics={showLyrics}
          isOnline={isOnline}
          isHydrating={isHydrating}
          importProgress={importProgress}
          dropMessage={dropMessage}
          playbackError={playbackError}
          storageStats={storageStats}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onSelectTrack={(id) => void playTrack(id)}
          onTogglePlayPause={() => void togglePlayPause()}
          onToggleShuffle={toggleShuffle}
          onToggleLyrics={() => setShowLyrics((prev) => !prev)}
          onUpdateMetadata={updateTrackMetadata}
          onUploadCover={setCustomCoverArt}
          onRefreshCover={refreshCoverArtOnline}
          onRemoveTrack={(id) => void removeTrack(id)}
          onClearLibrary={() => void clearLibrary()}
          onPickFiles={() => fileInputRef.current?.click()}
          onPickFolder={() => folderInputRef.current?.click()}
        />

        {/* Desktop Right-Hand Lyrics Panel */}
        {showLyrics && (
          <div className="hidden lg:block w-80 xl:w-96 shrink-0">
            <LyricsPanel
              track={activeTrack}
              status={activeTrack ? lyricsStatusMap[activeTrack.id] || 'idle' : 'idle'}
              currentTime={currentTime}
              isOnline={isOnline}
              onSeek={seek}
              onRefreshLyrics={(id) => void fetchLyricsForTrack(id, true)}
              onSaveManualLyrics={saveManualLyrics}
              onClose={() => setShowLyrics(false)}
            />
          </div>
        )}

        {/* Mobile / Tablet Lyrics Drawer Overlay (stays cleanly above persistent bottom bar) */}
        {showLyrics && (
          <div className="absolute inset-2 z-30 lg:hidden">
            <LyricsPanel
              track={activeTrack}
              status={activeTrack ? lyricsStatusMap[activeTrack.id] || 'idle' : 'idle'}
              currentTime={currentTime}
              isOnline={isOnline}
              onSeek={seek}
              onRefreshLyrics={(id) => void fetchLyricsForTrack(id, true)}
              onSaveManualLyrics={saveManualLyrics}
              onClose={() => setShowLyrics(false)}
            />
          </div>
        )}
      </div>

      {/* Persistent Bottom Playback Bar */}
      <BottomPlayerBar
        track={activeTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        isMuted={isMuted}
        isShuffled={isShuffled}
        repeatMode={repeatMode}
        showLyrics={showLyrics}
        isQueueView={activeView === 'queue'}
        onTogglePlayPause={() => void togglePlayPause()}
        onPrevious={previousTrack}
        onNext={nextTrack}
        onSeek={seek}
        onVolumeChange={setVolume}
        onToggleMute={toggleMute}
        onToggleShuffle={toggleShuffle}
        onCycleRepeat={cycleRepeatMode}
        onToggleLyrics={() => setShowLyrics((prev) => !prev)}
        onToggleQueueView={() =>
          setActiveView((prev) => (prev === 'queue' ? 'library' : 'queue'))
        }
        onUpdateMetadata={updateTrackMetadata}
        onUploadCover={setCustomCoverArt}
      />
    </div>
  );
}
