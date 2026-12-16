import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Film, Loader2, Search, Settings, X } from 'lucide-react';
import { searchTmdb } from '../lib/tmdb';
import { MediaItem, TMDBSearchResult } from '../types/media';
import { PosterImage } from './PosterImage';

interface SearchHeaderProps {
  items: MediaItem[];
  onSelectSearchResult: (result: TMDBSearchResult, existingItem?: MediaItem) => void;
  onOpenSettings: () => void;
}

const BUCKET_LABELS: Record<MediaItem['bucket'], string> = {
  watching: 'In Watching',
  waiting: 'In Waiting',
  up_next: 'In Up Next',
  watched: 'Already Watched',
};

export const SearchHeader: React.FC<SearchHeaderProps> = ({
  items,
  onSelectSearchResult,
  onOpenSettings,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TMDBSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const existingMap = React.useMemo(() => {
    const map = new Map<string, MediaItem>();
    for (const item of items) {
      map.set(`${item.mediaType}:${item.tmdbId}`, item);
    }
    return map;
  }, [items]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setError('');
      setLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await searchTmdb(trimmed);
        setResults(res);
        setOpen(true);
      } catch (err: any) {
        setError(err?.message || 'Unable to search TMDB right now.');
        setResults([]);
        setOpen(true);
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [query]);

  const handleSelect = (res: TMDBSearchResult) => {
    const existing = existingMap.get(`${res.mediaType}:${res.tmdbId}`);
    setOpen(false);
    setQuery('');
    setResults([]);
    onSelectSearchResult(res, existing);
  };

  return (
    <header className="sticky top-0 z-30 h-14 bg-[#09090b]/90 backdrop-blur-md border-b border-zinc-800/80">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-6">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
            <Film className="w-4 h-4 text-amber-400" />
          </div>
          <span className="font-display font-bold text-base sm:text-lg tracking-tight text-zinc-50 whitespace-nowrap shrink-0">
            WatchVault
          </span>
        </div>

        <div ref={containerRef} className="relative flex-1 max-w-xl">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (e.target.value.trim().length >= 2) setOpen(true);
              }}
              onFocus={() => {
                if (query.trim().length >= 2) setOpen(true);
              }}
              placeholder="Search TMDB movies, shows, animations..."
              aria-label="Search TMDB"
              className="w-full h-10 pl-9 pr-9 rounded-xl bg-[#111114] border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/70 transition-colors"
            />
            {loading ? (
              <Loader2 className="w-4 h-4 text-amber-400 animate-spin absolute right-3" />
            ) : query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setResults([]);
                  setOpen(false);
                }}
                aria-label="Clear search"
                className="absolute right-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center text-zinc-400 hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            ) : null}
          </div>

          {open && query.trim().length >= 2 && (
            <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-[#111114] border border-zinc-800 shadow-2xl overflow-hidden max-h-[70vh] overflow-y-auto z-50">
              {error ? (
                <div className="p-4 text-xs text-rose-300">{error}</div>
              ) : results.length === 0 && !loading ? (
                <div className="p-4 text-xs text-zinc-400">
                  No Movies, TV Shows, or Animations matched "{query.trim()}".
                </div>
              ) : (
                <ul className="divide-y divide-zinc-800/70">
                  {results.map((res) => {
                    const existing = existingMap.get(`${res.mediaType}:${res.tmdbId}`);
                    const isWatched = existing?.bucket === 'watched';
                    return (
                      <li key={`${res.mediaType}-${res.tmdbId}`}>
                        <button
                          type="button"
                          onClick={() => handleSelect(res)}
                          className="w-full text-left p-3 flex items-center gap-3 hover:bg-zinc-900/90 transition-colors"
                        >
                          <PosterImage
                            posterPath={res.posterPath}
                            title={res.title}
                            category={res.category}
                            className="w-11 h-16"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-sm font-medium text-zinc-100 truncate">
                              {res.title}
                            </p>
                            <p className="text-xs text-zinc-400">
                              {res.category}
                              {res.releaseYear ? ` · ${res.releaseYear}` : ''}
                            </p>
                            {existing && (
                              <div
                                className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                                  isWatched
                                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                                    : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3 shrink-0" />
                                <span>
                                  {BUCKET_LABELS[existing.bucket]}
                                  {isWatched && existing.watchedOrder
                                    ? ` (#${existing.watchedOrder})`
                                    : ''}
                                </span>
                              </div>
                            )}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open Settings"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-zinc-800 bg-[#111114] text-zinc-300 hover:text-zinc-50 hover:border-zinc-700 transition-colors shrink-0"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
