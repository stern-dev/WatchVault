import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Film,
  Loader2,
  Plus,
  RefreshCw,
  Star,
  User,
  VideoOff,
  WifiOff,
  X,
} from 'lucide-react';
import { getBackdropUrl, getProfileUrl, fetchTmdbRichDetails } from '../lib/tmdb';
import {
  MediaBucket,
  MediaItem,
  TMDBCollectionPart,
  TMDBRichDetails,
} from '../types/media';
import { MaasaiBeadDivider } from './KenyanMotifs';
import { PosterImage } from './PosterImage';
import { SeasonEpisodeChecklist } from './SeasonEpisodeChecklist';

interface TitleDetailsModalProps {
  item: MediaItem | null;
  existingItems: MediaItem[];
  isOnline: boolean;
  onClose: () => void;
  onQuickAddSequel: (part: TMDBCollectionPart) => Promise<void>;
  onSelectEpisode?: (
    item: MediaItem,
    seasonNumber: number,
    episodeNumber: number
  ) => Promise<void>;
}

const BUCKET_LABELS: Record<MediaBucket, string> = {
  watching: 'Watching',
  waiting: 'Waiting',
  up_next: 'Up Next',
  watched: 'Watched',
};

function formatRuntime(minutes: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function formatCollectionDate(dateStr: string): string {
  if (!dateStr) return 'Date TBA';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return dateStr.slice(0, 4) || 'Date TBA';
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function isValidYouTubeKey(key: string | null | undefined): key is string {
  return typeof key === 'string' && /^[a-zA-Z0-9_-]{6,20}$/.test(key.trim());
}

export const TitleDetailsModal: React.FC<TitleDetailsModalProps> = ({
  item,
  existingItems,
  isOnline,
  onClose,
  onQuickAddSequel,
  onSelectEpisode,
}) => {
  const [details, setDetails] = useState<TMDBRichDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [failedCastIds, setFailedCastIds] = useState<Record<number, boolean>>({});
  const [addingPartId, setAddingPartId] = useState<number | null>(null);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  useEffect(() => {
    if (!item) {
      setDetails(null);
      setError(null);
      setLoading(false);
      setFailedCastIds({});
      return;
    }

    if (!isOnline) {
      setDetails(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setFailedCastIds({});

    fetchTmdbRichDetails(item.mediaType, item.tmdbId)
      .then((res) => {
        if (!cancelled) {
          setDetails(res);
          setLoading(false);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err?.message || 'Could not load TMDB title details.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [item, isOnline, reloadNonce]);

  if (!item) return null;

  const runtimeLabel = formatRuntime(details?.runtime ?? null);
  const backdropUrl = getBackdropUrl(details?.backdropPath);
  const safeTrailerKey =
    details?.trailer && isValidYouTubeKey(details.trailer.key)
      ? details.trailer.key.trim()
      : null;

  const handleAddSequel = async (part: TMDBCollectionPart) => {
    if (addingPartId !== null) return;
    setAddingPartId(part.tmdbId);
    try {
      await onQuickAddSequel(part);
    } finally {
      setAddingPartId(null);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-md sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="title-details-heading"
    >
      <div className="w-full sm:max-w-3xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl glass-panel-elevated animate-bucket-enter">
        {/* Sticky Frosted Header */}
        <div className="sticky top-0 z-10 glass-bar border-b border-white/[0.08]">
          <div className="px-5 py-4 flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <PosterImage
                posterPath={details?.posterPath || item.posterPath}
                title={item.title}
                category={item.category}
                className="w-11 h-16 shrink-0"
              />
              <div className="min-w-0">
                <h2
                  id="title-details-heading"
                  className="font-display font-semibold text-base sm:text-lg text-zinc-50 leading-snug text-balance line-clamp-2"
                >
                  {details?.title || item.title}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span>{item.category}</span>
                  {(details?.releaseYear || item.releaseYear) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {details?.releaseYear || item.releaseYear}
                      </span>
                    </>
                  )}
                  {runtimeLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{runtimeLabel}</span>
                    </>
                  )}
                  {details?.voteAverage !== null && details?.voteAverage !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-amber-300">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {details.voteAverage.toFixed(1)}
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close title details"
              className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <MaasaiBeadDivider className="w-full h-[2px] opacity-80" />
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {/* 1. Inline Trailer Player / Backdrop Fallback */}
          {!isOnline ? (
            <div className="rounded-2xl glass-subtle p-5 flex items-center gap-3.5 text-xs text-zinc-300">
              <div className="w-10 h-10 rounded-xl bg-white/[0.06] flex items-center justify-center shrink-0">
                <WifiOff className="w-4 h-4 text-amber-400" />
              </div>
              <div className="space-y-0.5">
                <p className="font-medium text-zinc-100">Offline mode</p>
                <p className="text-zinc-400">
                  Showing your cached WatchVault details. Connect to load trailers, cast, and franchise updates.
                </p>
              </div>
            </div>
          ) : loading ? (
            <div className="aspect-video w-full rounded-2xl bg-white/[0.04] border border-white/[0.08] flex flex-col items-center justify-center gap-2.5 animate-pulse">
              <Loader2 className="w-5 h-5 text-amber-400 animate-spin" />
              <span className="text-xs text-zinc-400">Loading trailer and cast from TMDB...</span>
            </div>
          ) : error ? (
            <div className="rounded-2xl glass-subtle p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-rose-300">{error}</p>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="min-h-[38px] px-3.5 rounded-xl glass-input text-xs font-medium text-zinc-100 hover:bg-white/[0.09] flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                Retry
              </button>
            </div>
          ) : safeTrailerKey ? (
            <div className="space-y-2">
              <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-white/[0.1] shadow-lg">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${safeTrailerKey}?rel=0&modestbranding=1`}
                  title={details?.trailer?.name || `${item.title} Trailer`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>
              <p className="text-xs text-zinc-400 truncate">
                {details?.trailer?.type || 'Trailer'} · {details?.trailer?.name}
              </p>
            </div>
          ) : backdropUrl ? (
            <div className="relative aspect-[21/9] w-full rounded-2xl overflow-hidden border border-white/[0.08] bg-zinc-950">
              <img
                src={backdropUrl}
                alt={`${item.title} backdrop`}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-75"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#070709] via-[#070709]/35 to-transparent" />
              <div className="absolute bottom-3 left-4 flex items-center gap-1.5 text-xs text-zinc-300">
                <VideoOff className="w-3.5 h-3.5 text-zinc-400" />
                <span>No trailer available on TMDB</span>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl glass-subtle px-4 py-3.5 flex items-center gap-2 text-xs text-zinc-400">
              <VideoOff className="w-4 h-4 text-zinc-500 shrink-0" />
              <span>No trailer available on TMDB for this title.</span>
            </div>
          )}

          {/* 2. Synopsis, Genres & Saved Vault Context */}
          <section className="space-y-3">
            {details && details.genres.length > 0 && (
              <p className="text-xs font-medium text-amber-300/90">
                {details.genres.join(' · ')}
              </p>
            )}

            {details?.tagline && (
              <p className="text-sm italic text-zinc-300 leading-relaxed">
                “{details.tagline}”
              </p>
            )}

            {details?.overview ? (
              <p className="text-sm text-zinc-200 leading-relaxed">{details.overview}</p>
            ) : !loading && isOnline && !error ? (
              <p className="text-xs text-zinc-400">No synopsis provided on TMDB.</p>
            ) : null}

            {/* Saved local WatchVault snapshot */}
            <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-zinc-400">
                In <span className="font-medium text-emerald-400">{BUCKET_LABELS[item.bucket]}</span>
                {item.sourceTag && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-zinc-300">{item.sourceTag}</span>
                  </>
                )}
              </span>
              {item.sequelInfo && (
                <span className="text-zinc-400 truncate max-w-full">{item.sequelInfo}</span>
              )}
            </div>
            {item.memoryNote && (
              <p className="text-xs text-zinc-300 leading-relaxed">
                <span className="text-zinc-500">Note: </span>
                {item.memoryNote}
              </p>
            )}
          </section>

          {/* 3. Top Cast Horizontal Strip */}
          {details && details.cast.length > 0 && (
            <section className="space-y-3 pt-4 border-t border-white/[0.08]">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-sm text-zinc-100">
                  Top Cast
                </h3>
                <span className="text-xs font-mono text-zinc-400 tabular-nums">
                  {details.cast.length} billed
                </span>
              </div>

              <div className="flex gap-3 overflow-x-auto pb-1">
                {details.cast.map((actor) => {
                  const profileUrl = getProfileUrl(actor.profilePath);
                  const showImg = Boolean(profileUrl && !failedCastIds[actor.id]);
                  return (
                    <div key={actor.id} className="w-24 shrink-0 space-y-1.5">
                      <div className="w-24 h-28 rounded-xl overflow-hidden bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
                        {showImg ? (
                          <img
                            src={profileUrl!}
                            alt={actor.name}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedCastIds((prev) => ({ ...prev, [actor.id]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-6 h-6 text-zinc-500" />
                        )}
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-xs font-medium text-zinc-100 line-clamp-1">
                          {actor.name}
                        </p>
                        {actor.character && (
                          <p className="text-[11px] text-zinc-400 line-clamp-2 leading-tight">
                            {actor.character}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 4. Season Episode Checklist (TV & Animation) */}
          {item.mediaType === 'tv' && onSelectEpisode && (
            <section className="pt-4 border-t border-white/[0.08]">
              <SeasonEpisodeChecklist
                item={item}
                isOnline={isOnline}
                onSelectEpisode={(seasonNum, episodeNum) =>
                  onSelectEpisode(item, seasonNum, episodeNum)
                }
              />
            </section>
          )}

          {/* 5. Franchise Collection Explorer (Movies) */}
          {details && details.collectionParts.length > 1 && (
            <section className="space-y-3 pt-4 border-t border-white/[0.08]">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display font-semibold text-sm text-zinc-100 flex items-center gap-2 truncate">
                    <Film className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="truncate">
                      {details.collectionName || 'Franchise Collection'}
                    </span>
                  </h3>
                </div>
                <span className="text-xs font-mono text-zinc-400 tabular-nums shrink-0">
                  {details.collectionParts.length} parts
                </span>
              </div>

              <div className="divide-y divide-white/[0.07]">
                {details.collectionParts.map((part, idx) => {
                  const existing = existingItems.find(
                    (ex) => ex.mediaType === 'movie' && ex.tmdbId === part.tmdbId
                  );
                  const isCurrent = part.tmdbId === item.tmdbId;
                  const isAdding = addingPartId === part.tmdbId;

                  return (
                    <div
                      key={part.tmdbId}
                      className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PosterImage
                          posterPath={part.posterPath}
                          title={part.title}
                          category={item.category}
                          className="w-11 h-16 shrink-0"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-mono text-zinc-500 tabular-nums">
                            Part {idx + 1}
                            {isCurrent ? ' · Viewing' : ''}
                          </p>
                          <p className="text-sm font-medium text-zinc-100 truncate">
                            {part.title}
                          </p>
                          <p className="text-xs font-mono text-zinc-400 tabular-nums">
                            {formatCollectionDate(part.releaseDate)}
                            {!part.isReleased && part.releaseDate ? ' · Upcoming' : ''}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {existing ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            In {BUCKET_LABELS[existing.bucket]}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={addingPartId !== null}
                            onClick={() => handleAddSequel(part)}
                            className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap disabled:opacity-50 ${
                              part.isReleased
                                ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-zinc-950 hover:brightness-105'
                                : 'glass-subtle text-amber-300 hover:border-amber-400/40'
                            }`}
                          >
                            {isAdding ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" />
                            )}
                            {part.isReleased ? 'Queue Sequel' : 'Track Upcoming'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
