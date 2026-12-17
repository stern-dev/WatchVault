import React, { useState } from 'react';
import { Clapperboard, Film, Tv } from 'lucide-react';
import { getPosterUrl } from '../lib/tmdb';
import { MediaCategory } from '../types/media';

interface PosterImageProps {
  posterPath: string | null | undefined;
  title: string;
  category: MediaCategory;
  className?: string;
}

export const PosterImage: React.FC<PosterImageProps> = React.memo(({
  posterPath,
  title,
  category,
  className = 'w-20 h-[120px]',
}) => {
  const [failed, setFailed] = useState(false);
  const url = getPosterUrl(posterPath);

  if (!url || failed) {
    const Icon = category === 'Movie' ? Film : category === 'Animation' ? Clapperboard : Tv;
    return (
      <div
        className={`${className} shrink-0 rounded-xl bg-gradient-to-br from-[#1f1922] via-[#131218] to-[#08080b] border border-white/[0.1] flex flex-col items-center justify-center p-2 text-center select-none`}
        aria-label={title}
      >
        <Icon className="w-5 h-5 text-amber-400/70 mb-1.5" />
        <span className="text-[10px] leading-tight text-zinc-300 line-clamp-2 font-medium">
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={`${title} poster`}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`${className} shrink-0 rounded-xl object-cover bg-[#101014] border border-white/[0.1] shadow-md`}
    />
  );
});
