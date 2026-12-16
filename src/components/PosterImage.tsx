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

export const PosterImage: React.FC<PosterImageProps> = ({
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
        className={`${className} shrink-0 rounded-xl bg-gradient-to-br from-zinc-800 via-zinc-900 to-zinc-950 border border-zinc-800 flex flex-col items-center justify-center p-2 text-center select-none`}
        aria-label={title}
      >
        <Icon className="w-5 h-5 text-zinc-500 mb-1.5" />
        <span className="text-[10px] leading-tight text-zinc-400 line-clamp-2 font-medium">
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
      onError={() => setFailed(true)}
      className={`${className} shrink-0 rounded-xl object-cover bg-zinc-900 border border-zinc-800/80`}
    />
  );
};
