import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCheck, ListChecks, Loader2, WifiOff } from 'lucide-react';
import { fetchTmdbSeasonEpisodes } from '../lib/tmdb';
import { MediaItem, SeasonMapEntry, TMDBEpisodeEntry } from '../types/media';

interface SeasonEpisodeChecklistProps {
  item: MediaItem;
  isOnline: boolean;
  onSelectEpisode: (seasonNumber: number, episodeNumber: number) => Promise<void>;
}

function pad2(n: number): string {
  return String(Math.max(0, n)).padStart(2, '0');
}

function buildFallbackEpisodes(count: number): TMDBEpisodeEntry[] {
  const safeCount = Math.max(1, Math.min(500, count));
  return Array.from({ length: safeCount }, (_, i) => ({
    episodeNumber: i + 1,
    name: `Episode ${i + 1}`,
    runtime: null,
    airDate: '',
  }));
}

export const SeasonEpisodeChecklist: React.FC<SeasonEpisodeChecklistProps> = ({
  item,
  isOnline,
  onSelectEpisode,
}) => {
  const seasons: SeasonMapEntry[] = useMemo(() => {
    if (item.seasonsMap && item.seasonsMap.length > 0) {
      return [...item.seasonsMap].sort((a, b) => a.seasonNumber - b.seasonNumber);
    }
    return [
      {
        seasonNumber: Math.max(1, item.currentSeason || 1),
        episodeCount: Math.max(1, item.currentEpisode || 12),
      },
    ];
  }, [item.seasonsMap, item.currentSeason, item.currentEpisode]);

  const [selectedSeason, setSelectedSeason] = useState<number>(
    () => Math.max(1, item.currentSeason || seasons[0]?.seasonNumber || 1)
  );
  const [episodesBySeason, setEpisodesBySeason] = useState<Record<number, TMDBEpisodeEntry[]>>({});
  const [loadingSeason, setLoadingSeason] = useState<number | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [savingEpisodeKey, setSavingEpisodeKey] = useState<string | null>(null);
  const lastItemIdRef = useRef<string>(item.id);

  useEffect(() => {
    if (lastItemIdRef.current !== item.id) {
      lastItemIdRef.current = item.id;
      setEpisodesBySeason({});
      setFetchError(null);
      setSelectedSeason(Math.max(1, item.currentSeason || seasons[0]?.seasonNumber || 1));
    }
  }, [item.id, item.currentSeason, seasons]);

  useEffect(() => {
    if (!seasons.some((s) => s.seasonNumber === selectedSeason)) {
      setSelectedSeason(seasons[0]?.seasonNumber || 1);
    }
  }, [seasons, selectedSeason]);

  const currentSeasonMeta = useMemo(
    () => seasons.find((s) => s.seasonNumber === selectedSeason) || seasons[0],
    [seasons, selectedSeason]
  );

  useEffect(() => {
    if (item.mediaType !== 'tv') return;
    if (episodesBySeason[selectedSeason]) return;
    if (!isOnline) {
      setFetchError(null);
      setLoadingSeason(null);
      return;
    }

    let cancelled = false;
    setLoadingSeason(selectedSeason);
    setFetchError(null);

    fetchTmdbSeasonEpisodes(item.tmdbId, selectedSeason)
      .then((data) => {
        if (!cancelled) {
          setEpisodesBySeason((prev) => ({
            ...prev,
            [selectedSeason]:
              data.episodes.length > 0
                ? data.episodes
                : buildFallbackEpisodes(currentSeasonMeta?.episodeCount || 1),
          }));
          setLoadingSeason(null);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setFetchError(err?.message || 'Could not load TMDB episode names.');
          setLoadingSeason(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    item.mediaType,
    item.tmdbId,
    selectedSeason,
    isOnline,
    episodesBySeason,
    currentSeasonMeta?.episodeCount,
  ]);

  const episodes: TMDBEpisodeEntry[] = useMemo(() => {
    const cached = episodesBySeason[selectedSeason];
    if (cached && cached.length > 0) return cached;
    return buildFallbackEpisodes(currentSeasonMeta?.episodeCount || 1);
  }, [episodesBySeason, selectedSeason, currentSeasonMeta?.episodeCount]);

  const isUsingFallbackNames = !episodesBySeason[selectedSeason];
  const watchedInSeason =
    item.bucket === 'watched'
      ? episodes.length
      : selectedSeason < item.currentSeason
      ? episodes.length
      : selectedSeason === item.currentSeason
      ? Math.min(episodes.length, Math.max(0, item.currentEpisode))
      : 0;
  const seasonComplete = episodes.length > 0 && watchedInSeason >= episodes.length;

  const handleTapEpisode = async (epNumber: number) => {
    if (savingEpisodeKey) return;
    const isExactCurrent =
      item.bucket !== 'watched' &&
      selectedSeason === item.currentSeason &&
      epNumber === item.currentEpisode;
    const nextEpisode = isExactCurrent ? Math.max(0, epNumber - 1) : epNumber;

    setSavingEpisodeKey(`${selectedSeason}:${epNumber}`);
    try {
      await onSelectEpisode(selectedSeason, nextEpisode);
    } finally {
      setSavingEpisodeKey(null);
    }
  };

  const handleMarkSeasonWatched = async () => {
    if (savingEpisodeKey || episodes.length === 0) return;
    const lastEp = episodes[episodes.length - 1].episodeNumber;
    setSavingEpisodeKey(`${selectedSeason}:all`);
    try {
      await onSelectEpisode(selectedSeason, lastEp);
    } finally {
      setSavingEpisodeKey(null);
    }
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListChecks className="w-4 h-4 text-amber-400 shrink-0" />
          <h3 className="font-display font-semibold text-sm text-zinc-100">
            Season Checklist
          </h3>
          <span className="text-xs font-mono text-zinc-400 tabular-nums">
            {watchedInSeason}/{episodes.length} eps
          </span>
        </div>

        {!seasonComplete && episodes.length > 0 && (
          <button
            type="button"
            disabled={savingEpisodeKey !== null}
            onClick={handleMarkSeasonWatched}
            className="min-h-[36px] px-3 rounded-xl glass-subtle text-xs font-medium text-emerald-300 hover:border-emerald-400/45 disabled:opacity-50 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            {savingEpisodeKey === `${selectedSeason}:all` ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCheck className="w-3.5 h-3.5" />
            )}
            Finish S{pad2(selectedSeason)}
          </button>
        )}
      </div>

      {/* Season Selector */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Seasons">
        {seasons.map((s) => {
          const active = s.seasonNumber === selectedSeason;
          return (
            <button
              key={s.seasonNumber}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedSeason(s.seasonNumber)}
              className={`min-h-[38px] px-3 rounded-xl font-mono text-xs border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                active
                  ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                  : 'glass-subtle text-zinc-300 hover:border-white/20'
              }`}
            >
              S{pad2(s.seasonNumber)}
            </button>
          );
        })}
      </div>

      {!isOnline && (
        <p className="text-xs text-zinc-400 flex items-center gap-1.5">
          <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          Offline — showing episode numbers from your saved library.
        </p>
      )}
      {fetchError && isOnline && (
        <p className="text-xs text-zinc-400">
          Using saved episode counts ({fetchError}).
        </p>
      )}

      {loadingSeason === selectedSeason && isUsingFallbackNames ? (
        <div className="space-y-2 py-1">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-12 rounded-xl bg-white/[0.04] animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="divide-y divide-white/[0.07] max-h-72 overflow-y-auto pr-1">
          {episodes.map((ep) => {
            const isWatched =
              item.bucket === 'watched' ||
              selectedSeason < item.currentSeason ||
              (selectedSeason === item.currentSeason && ep.episodeNumber <= item.currentEpisode);
            const isNextUp =
              item.bucket !== 'watched' &&
              selectedSeason === item.currentSeason &&
              ep.episodeNumber === item.currentEpisode + 1;
            const isSaving = savingEpisodeKey === `${selectedSeason}:${ep.episodeNumber}`;

            return (
              <button
                key={ep.episodeNumber}
                type="button"
                disabled={savingEpisodeKey !== null}
                onClick={() => handleTapEpisode(ep.episodeNumber)}
                className="w-full min-h-[48px] py-2.5 px-2 flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] rounded-lg transition-colors disabled:opacity-60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                      isWatched
                        ? 'bg-emerald-500 border-emerald-400 text-zinc-950'
                        : isNextUp
                        ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                        : 'border-white/15 bg-white/[0.03] text-transparent'
                    }`}
                  >
                    {isSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />
                    ) : (
                      <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                    )}
                  </span>

                  <div className="min-w-0">
                    <p
                      className={`text-xs sm:text-sm truncate ${
                        isWatched
                          ? 'text-zinc-400'
                          : isNextUp
                          ? 'font-medium text-zinc-50'
                          : 'text-zinc-200'
                      }`}
                    >
                      <span className="font-mono text-xs text-zinc-400 mr-2 tabular-nums">
                        E{pad2(ep.episodeNumber)}
                      </span>
                      {ep.name}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2 text-xs font-mono tabular-nums">
                  {isNextUp && <span className="text-amber-300 font-sans font-medium">Next</span>}
                  {ep.runtime && <span className="text-zinc-500">{ep.runtime}m</span>}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
