import React, { useMemo, useState } from 'react';
import { Disc3 } from 'lucide-react';
import { getArtworkSeedVisuals } from '../utils/coverArtLookup';

interface TrackArtworkProps {
  coverDataUrl: string | null;
  title: string;
  artist: string;
  size?: 'sm' | 'lg';
  isPlaying?: boolean;
  className?: string;
}

export const TrackArtwork: React.FC<TrackArtworkProps> = ({
  coverDataUrl,
  title,
  artist,
  size = 'lg',
  isPlaying = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const { palette, angle, initials } = useMemo(
    () => getArtworkSeedVisuals(artist, title),
    [artist, title]
  );

  // Reset image error state if URL changes
  React.useEffect(() => {
    setImgFailed(false);
  }, [coverDataUrl]);

  if (coverDataUrl && !imgFailed) {
    return (
      <div
        className={`relative overflow-hidden bg-zinc-900 ${
          size === 'lg' ? 'rounded-2xl' : 'rounded-lg'
        } ${className}`}
      >
        <img
          src={coverDataUrl}
          alt={`${title} by ${artist} cover art`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300"
        />
      </div>
    );
  }

  // Fallback abstract / gradient artwork card
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden select-none ${
        size === 'lg' ? 'rounded-2xl' : 'rounded-lg'
      } ${className}`}
      style={{
        background: `linear-gradient(${angle}deg, ${palette[0]} 0%, ${palette[1]} 65%, ${palette[2]} 100%)`,
      }}
      aria-label={`${title} artwork placeholder`}
    >
      {/* Subtle geometric vinyl grooves */}
      <svg
        viewBox="0 0 200 200"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
        aria-hidden="true"
      >
        <circle cx="100" cy="100" r="82" fill="none" stroke="white" strokeWidth="1" />
        <circle cx="100" cy="100" r="62" fill="none" stroke="white" strokeWidth="0.75" />
        <circle cx="100" cy="100" r="42" fill="none" stroke="white" strokeWidth="0.75" />
      </svg>

      {size === 'lg' ? (
        <div className="relative z-10 flex flex-col items-center justify-center px-4 text-center">
          <div
            className={`mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-black/25 text-white backdrop-blur-xs ${
              isPlaying ? 'animate-[spin_8s_linear_infinite]' : ''
            }`}
          >
            <Disc3 className="h-6 w-6" />
          </div>
          <span className="font-display text-2xl font-bold tracking-tight text-white/95 drop-shadow-xs">
            {initials}
          </span>
          <span className="mt-1 max-w-[160px] truncate text-xs font-medium text-white/80">
            {artist}
          </span>
        </div>
      ) : (
        <span className="relative z-10 font-display text-xs font-semibold text-white/95">
          {initials}
        </span>
      )}
    </div>
  );
};
