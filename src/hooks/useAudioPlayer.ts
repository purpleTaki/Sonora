import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RepeatMode, Track } from '../types/music';

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function useAudioPlayer(tracks: Track[]) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('sonora:volume');
      if (saved !== null) {
        const parsed = Number.parseFloat(saved);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) return parsed;
      }
    } catch {
      // ignore
    }
    return 0.85;
  });
  const [isMuted, setIsMuted] = useState(false);
  const [isShuffled, setIsShuffled] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [shuffledIds, setShuffledIds] = useState<string[]>([]);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const playableTracks = useMemo(
    () => tracks.filter((t) => t.hasPlayableAudio && t.objectUrl),
    [tracks]
  );

  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === activeTrackId) || null,
    [tracks, activeTrackId]
  );

  // Sync shuffle order when tracks or shuffle mode changes
  useEffect(() => {
    if (!isShuffled) {
      setShuffledIds([]);
      return;
    }
    const ids = playableTracks.map((t) => t.id);
    if (activeTrackId && ids.includes(activeTrackId)) {
      const others = shuffleArray(ids.filter((id) => id !== activeTrackId));
      setShuffledIds([activeTrackId, ...others]);
    } else {
      setShuffledIds(shuffleArray(ids));
    }
  }, [isShuffled, playableTracks, activeTrackId]);

  const queueIds = useMemo(() => {
    const playableSet = new Set(playableTracks.map((t) => t.id));
    if (isShuffled && shuffledIds.length > 0) {
      const valid = shuffledIds.filter((id) => playableSet.has(id));
      const missing = playableTracks.map((t) => t.id).filter((id) => !valid.includes(id));
      return [...valid, ...missing];
    }
    return playableTracks.map((t) => t.id);
  }, [isShuffled, shuffledIds, playableTracks]);

  // Select first playable track automatically if none selected
  useEffect(() => {
    if (!activeTrackId && tracks.length > 0) {
      const firstPlayable = tracks.find((t) => t.hasPlayableAudio) || tracks[0];
      if (firstPlayable) {
        setActiveTrackId(firstPlayable.id);
      }
    } else if (activeTrackId && !tracks.some((t) => t.id === activeTrackId)) {
      const next = tracks.find((t) => t.hasPlayableAudio) || tracks[0] || null;
      setActiveTrackId(next ? next.id : null);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
    }
  }, [tracks, activeTrackId]);

  // Ensure Audio instance exists once
  if (!audioRef.current && typeof Audio !== 'undefined') {
    audioRef.current = new Audio();
    audioRef.current.preload = 'metadata';
  }

  const playTrack = useCallback(
    async (trackId: string) => {
      const target = tracks.find((t) => t.id === trackId);
      const audio = audioRef.current;
      if (!target || !audio) return;

      if (!target.hasPlayableAudio || !target.objectUrl) {
        setActiveTrackId(target.id);
        setIsPlaying(false);
        setPlaybackError(
          `"${target.title}" is metadata-only in browser cache. Re-select the MP3 file to play.`
        );
        return;
      }

      setPlaybackError(null);
      const isNewSource = audio.src !== target.objectUrl;
      setActiveTrackId(target.id);

      if (isNewSource) {
        audio.src = target.objectUrl;
        audio.load();
        setCurrentTime(0);
        setDuration(target.duration || 0);
      }

      try {
        await audio.play();
        setIsPlaying(true);
      } catch (err) {
        setIsPlaying(false);
        if ((err as Error)?.name !== 'AbortError') {
          setPlaybackError('Playback could not start. Click Play to resume.');
        }
      }
    },
    [tracks]
  );

  // When activeTrack changes while paused, load its source cleanly
  const loadedSignatureRef = useRef<string | null>(null);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!activeTrack || !activeTrack.objectUrl) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      loadedSignatureRef.current = null;
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      return;
    }

    if (loadedSignatureRef.current !== activeTrack.objectUrl) {
      loadedSignatureRef.current = activeTrack.objectUrl;
      audio.src = activeTrack.objectUrl;
      audio.load();
      setCurrentTime(0);
      setDuration(activeTrack.duration || 0);
      if (isPlaying) {
        void audio.play().catch(() => setIsPlaying(false));
      }
    }
  }, [activeTrack, isPlaying]);

  // Apply volume & mute
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  const setVolume = useCallback((nextVolume: number) => {
    const clamped = Math.max(0, Math.min(1, nextVolume));
    setVolumeState(clamped);
    if (clamped > 0) setIsMuted(false);
    try {
      localStorage.setItem('sonora:volume', String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const togglePlayPause = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!activeTrack) {
      const first = playableTracks[0];
      if (first) await playTrack(first.id);
      return;
    }

    if (!activeTrack.hasPlayableAudio || !activeTrack.objectUrl) {
      setPlaybackError(
        `"${activeTrack.title}" needs its MP3 file re-selected before playback.`
      );
      return;
    }

    setPlaybackError(null);
    if (audio.paused) {
      try {
        if (audio.src !== activeTrack.objectUrl) {
          audio.src = activeTrack.objectUrl;
          audio.load();
        }
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
        setPlaybackError('Browser blocked playback — tap Play again.');
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [activeTrack, playableTracks, playTrack]);

  const seek = useCallback((timeSeconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(timeSeconds)) return;
    const maxDur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
    const clamped = Math.max(0, Math.min(timeSeconds, maxDur || timeSeconds));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, [duration]);

  const nextTrack = useCallback(
    (fromEnded = false) => {
      if (queueIds.length === 0) return;

      if (fromEnded && repeatMode === 'one') {
        seek(0);
        void audioRef.current?.play().catch(() => setIsPlaying(false));
        return;
      }

      const currentIdx = activeTrackId ? queueIds.indexOf(activeTrackId) : -1;
      if (currentIdx === -1) {
        void playTrack(queueIds[0]);
        return;
      }

      if (currentIdx + 1 < queueIds.length) {
        void playTrack(queueIds[currentIdx + 1]);
      } else if (repeatMode === 'all' || !fromEnded) {
        void playTrack(queueIds[0]);
      } else {
        setIsPlaying(false);
        seek(0);
      }
    },
    [queueIds, activeTrackId, repeatMode, playTrack, seek]
  );

  const previousTrack = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      seek(0);
      return;
    }
    if (queueIds.length === 0) return;
    const currentIdx = activeTrackId ? queueIds.indexOf(activeTrackId) : -1;
    if (currentIdx <= 0) {
      void playTrack(queueIds[queueIds.length - 1]);
    } else {
      void playTrack(queueIds[currentIdx - 1]);
    }
  }, [queueIds, activeTrackId, playTrack, seek]);

  const toggleShuffle = useCallback(() => {
    setIsShuffled((prev) => !prev);
  }, []);

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  // Latest callbacks ref for audio & MediaSession listeners
  const handlersRef = useRef({
    nextTrack,
    previousTrack,
    togglePlayPause,
    seek,
  });
  handlersRef.current = { nextTrack, previousTrack, togglePlayPause, seek };

  // Wire HTMLAudioElement events
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onDurationChange = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => handlersRef.current.nextTrack(true);
    const onError = () => {
      setIsPlaying(false);
      setPlaybackError('Could not decode this MP3 file in the browser.');
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    };
  }, []);

  // MediaSession API integration
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    if (!activeTrack) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
      return;
    }

    const artwork: MediaImage[] = activeTrack.coverDataUrl
      ? [{ src: activeTrack.coverDataUrl, sizes: '512x512', type: 'image/jpeg' }]
      : [{ src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' }];

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: activeTrack.title,
        artist: activeTrack.artist,
        album: activeTrack.album || 'Local Library',
        artwork,
      });
    } catch {
      // Ignore MediaMetadata errors on older browsers
    }

    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
  }, [activeTrack, isPlaying]);

  // Register MediaSession action handlers once
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    const safeSetHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Unsupported action in this browser
      }
    };

    safeSetHandler('play', () => void handlersRef.current.togglePlayPause());
    safeSetHandler('pause', () => void handlersRef.current.togglePlayPause());
    safeSetHandler('previoustrack', () => handlersRef.current.previousTrack());
    safeSetHandler('nexttrack', () => handlersRef.current.nextTrack(false));
    safeSetHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        handlersRef.current.seek(details.seekTime);
      }
    });
    safeSetHandler('seekbackward', (details) => {
      const audio = audioRef.current;
      if (audio) {
        handlersRef.current.seek(audio.currentTime - (details.seekOffset || 10));
      }
    });
    safeSetHandler('seekforward', (details) => {
      const audio = audioRef.current;
      if (audio) {
        handlersRef.current.seek(audio.currentTime + (details.seekOffset || 10));
      }
    });

    return () => {
      safeSetHandler('play', null);
      safeSetHandler('pause', null);
      safeSetHandler('previoustrack', null);
      safeSetHandler('nexttrack', null);
      safeSetHandler('seekto', null);
      safeSetHandler('seekbackward', null);
      safeSetHandler('seekforward', null);
    };
  }, []);

  // Sync MediaSession position state cleanly
  useEffect(() => {
    if (!('mediaSession' in navigator) || !('setPositionState' in navigator.mediaSession)) return;
    if (!activeTrack || !Number.isFinite(duration) || duration <= 0) return;

    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: 1,
        position: Math.min(currentTime, duration),
      });
    } catch {
      // Ignore invalid position errors during track switch
    }
  }, [activeTrack, currentTime, duration]);

  return {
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
    nextTrack: () => nextTrack(false),
    previousTrack,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
  };
}
