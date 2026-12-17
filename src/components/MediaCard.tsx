import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Info,
  ListChecks,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { MediaBucket, MediaItem } from '../types/media';
import { PosterImage } from './PosterImage';

interface MediaCardProps {
  item: MediaItem;
  availableCustomTags: string[];
  onIncrementEpisode: (item: MediaItem) => Promise<void>;
  onUpdateMovieProgress: (item: MediaItem, percent: number) => Promise<void>;
  onMoveBucket: (item: MediaItem, targetBucket: MediaBucket) => Promise<void>;
  onSaveNote: (item: MediaItem, note: string) => Promise<void>;
  onUpdateCustomTags: (item: MediaItem, tags: string[]) => Promise<void>;
  onEdit: (item: MediaItem) => void;
  onOpenDetails: (item: MediaItem) => void;
  onOpenEpisodes: (item: MediaItem) => void;
  onIncrementRewatch: (item: MediaItem) => Promise<void>;
}

function pad2(n: number): string {
  return String(Math.max(0, n)).padStart(2, '0');
}

function computeSeriesTotals(item: MediaItem) {
  const seasons = item.seasonsMap || [];
  if (seasons.length === 0) {
    return { watchedEps: item.currentEpisode, totalEps: Math.max(1, item.currentEpisode) };
  }
  let totalEps = 0;
  let watchedEps = 0;
  for (const s of seasons) {
    totalEps += s.episodeCount;
    if (s.seasonNumber < item.currentSeason) {
      watchedEps += s.episodeCount;
    } else if (s.seasonNumber === item.currentSeason) {
      watchedEps += Math.min(item.currentEpisode, s.episodeCount || item.currentEpisode);
    }
  }
  return {
    watchedEps,
    totalEps: Math.max(totalEps, watchedEps, 1),
  };
}

function formatCompletedDate(val: string | number | null): string {
  if (!val) return '';
  const date = typeof val === 'number' ? new Date(val) : new Date(val);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatUpcomingRelease(
  dateStr: string | null | undefined,
  mediaType: 'movie' | 'tv'
): { formattedDate: string; countdown: string; isTodayOrPast: boolean } | null {
  if (!dateStr) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const targetUtc = Date.UTC(year, month, day);
  if (Number.isNaN(targetUtc)) return null;

  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((targetUtc - todayUtc) / 86_400_000);

  const formattedDate = new Date(year, month, day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  let countdown = '';
  if (diffDays === 0) {
    countdown = mediaType === 'tv' ? 'Airing today' : 'Releases today';
  } else if (diffDays === 1) {
    countdown = 'in 1 day';
  } else if (diffDays > 1) {
    countdown = `in ${diffDays} days`;
  } else {
    countdown = mediaType === 'tv' ? 'Aired' : 'Released';
  }

  return { formattedDate, countdown, isTodayOrPast: diffDays <= 0 };
}

export const MediaCard: React.FC<MediaCardProps> = React.memo(({
  item,
  availableCustomTags,
  onIncrementEpisode,
  onUpdateMovieProgress,
  onMoveBucket,
  onSaveNote,
  onUpdateCustomTags,
  onEdit,
  onOpenDetails,
  onOpenEpisodes,
  onIncrementRewatch,
}) => {
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(item.memoryNote);
  const [savingNote, setSavingNote] = useState(false);
  const [tagMenuOpen, setTagMenuOpen] = useState(false);
  const [newTagInput, setNewTagInput] = useState('');
  const [savingTags, setSavingTags] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [moviePct, setMoviePct] = useState(
    item.mediaType === 'movie' ? Math.min(99, Math.max(0, item.currentEpisode)) : 0
  );

  const itemTags = item.customTags || [];

  useEffect(() => {
    setNoteDraft(item.memoryNote);
  }, [item.memoryNote]);

  useEffect(() => {
    if (item.mediaType === 'movie') {
      setMoviePct(Math.min(99, Math.max(0, item.currentEpisode)));
    }
  }, [item.currentEpisode, item.mediaType]);

  const { watchedEps, totalEps } = computeSeriesTotals(item);
  const tvProgressPct = Math.min(100, Math.round((watchedEps / totalEps) * 100));
  const upcomingRelease =
    item.bucket === 'waiting'
      ? formatUpcomingRelease(item.nextReleaseDate, item.mediaType)
      : null;

  const commitNote = async () => {
    const trimmed = noteDraft.trim();
    if (trimmed === item.memoryNote.trim()) {
      setEditingNote(false);
      return;
    }
    setSavingNote(true);
    try {
      await onSaveNote(item, trimmed);
      setEditingNote(false);
    } finally {
      setSavingNote(false);
    }
  };

  const handleToggleTag = async (tag: string) => {
    if (savingTags) return;
    const exists = itemTags.some((t) => t.toLowerCase() === tag.toLowerCase());
    const next = exists
      ? itemTags.filter((t) => t.toLowerCase() !== tag.toLowerCase())
      : [...itemTags, tag].slice(0, 15);
    setSavingTags(true);
    try {
      await onUpdateCustomTags(item, next);
    } finally {
      setSavingTags(false);
    }
  };

  const handleCreateAndAttachTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTagInput.trim().slice(0, 30);
    if (!cleaned || savingTags) return;
    const exists = itemTags.some((t) => t.toLowerCase() === cleaned.toLowerCase());
    if (!exists && itemTags.length < 15) {
      setSavingTags(true);
      try {
        await onUpdateCustomTags(item, [...itemTags, cleaned]);
      } finally {
        setSavingTags(false);
      }
    }
    setNewTagInput('');
  };

  const handlePlusOne = async () => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await onIncrementEpisode(item);
    } finally {
      setBusyAction(false);
    }
  };

  const handleMove = async (target: MediaBucket) => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await onMoveBucket(item, target);
    } finally {
      setBusyAction(false);
    }
  };

  const handleRewatch = async () => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await onIncrementRewatch(item);
    } finally {
      setBusyAction(false);
    }
  };

  const commitMovieSlider = async () => {
    if (moviePct === item.currentEpisode) return;
    await onUpdateMovieProgress(item, moviePct);
  };

  const tagOptions = Array.from(new Set([...availableCustomTags, ...itemTags]));

  return (
    <article
      className={`glass-panel card-perf rounded-2xl transition-all duration-150 p-3.5 sm:p-4 flex flex-col justify-between gap-3 ${
        item.bucket === 'waiting' && item.hasNewRelease
          ? '!border-amber-400/55 shadow-[0_0_28px_-10px_rgba(245,158,11,0.38)]'
          : 'hover:border-white/[0.16]'
      }`}
    >
      <div className="flex gap-3.5">
        <PosterImage
          posterPath={item.posterPath}
          title={item.title}
          category={item.category}
          className="w-20 h-[120px]"
        />

        <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
          <div>
            <div className="flex items-start justify-between gap-1.5">
              <h3 className="font-display font-semibold text-[15px] leading-snug text-zinc-50 line-clamp-2">
                {item.title}
              </h3>
              <div className="flex items-center shrink-0 -mr-1.5 -mt-1">
                <button
                  type="button"
                  onClick={() => onOpenDetails(item)}
                  aria-label={`Details and trailer for ${item.title}`}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-amber-300 hover:bg-zinc-800/60 transition-colors"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTagMenuOpen((v) => !v)}
                  aria-label={`Tag ${item.title}`}
                  aria-expanded={tagMenuOpen}
                  className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors ${
                    tagMenuOpen || itemTags.length > 0
                      ? 'text-amber-400 hover:bg-zinc-800/60'
                      : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/60'
                  }`}
                >
                  <Tag className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  aria-label={`Edit ${item.title}`}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Zero-pill unboxed metadata with typographic separators */}
            <p className="mt-1 text-xs text-zinc-400 leading-relaxed break-words">
              <span>{item.category}</span>
              {item.releaseYear && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{item.releaseYear}</span>
                </>
              )}
              {item.sourceTag && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="text-zinc-300">{item.sourceTag}</span>
                </>
              )}
              {itemTags.map((tag) => (
                <React.Fragment key={tag}>
                  <span aria-hidden="true"> · </span>
                  <span className="text-amber-300/90">{tag}</span>
                </React.Fragment>
              ))}
            </p>

            {item.bucket === 'waiting' && item.hasNewRelease && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                <span>New Release Available</span>
              </p>
            )}

            {item.bucket === 'watched' &&
              (item.watchedOrder !== null ||
                item.completedAt ||
                (item.rewatchCount ?? 0) > 0) && (
                <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                  {item.watchedOrder !== null && (
                    <span className="font-mono font-semibold text-emerald-400">
                      #{item.watchedOrder}
                    </span>
                  )}
                  {item.watchedOrder !== null && item.completedAt && (
                    <span className="text-zinc-500" aria-hidden="true">·</span>
                  )}
                  {item.completedAt && (
                    <span className="text-zinc-400">{formatCompletedDate(item.completedAt)}</span>
                  )}
                  {(item.rewatchCount ?? 0) > 0 && (
                    <>
                      <span className="text-zinc-500" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-amber-300 font-medium">
                        {item.rewatchCount}x rewatched
                      </span>
                    </>
                  )}
                </p>
              )}
          </div>

          {/* Bucket-specific primary controls */}
          {item.bucket === 'watching' && item.mediaType === 'tv' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-mono text-zinc-300">
                <span>
                  S{pad2(item.currentSeason)} E{pad2(item.currentEpisode)}
                </span>
                <span className="text-zinc-400">
                  {watchedEps}/{totalEps} eps
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-rose-500/90 transition-all duration-200"
                  style={{ width: `${tvProgressPct}%` }}
                />
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handlePlusOne}
                  className="flex-1 min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3 text-xs font-semibold text-zinc-950 hover:brightness-105 active:scale-[0.98] disabled:opacity-60 shadow-sm shadow-amber-500/20 transition-all whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  1 Ep
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => onOpenEpisodes(item)}
                  aria-label={`Season episodes for ${item.title}`}
                  className="min-h-[42px] px-3 rounded-xl glass-subtle text-xs font-medium text-zinc-200 hover:text-amber-300 hover:border-amber-400/40 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <ListChecks className="w-3.5 h-3.5 text-amber-400" />
                  Episodes
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleMove('watched')}
                  title="Mark series watched"
                  className="min-h-[42px] px-3 rounded-xl glass-subtle text-xs font-medium text-zinc-300 hover:text-emerald-300 hover:border-emerald-400/40 transition-colors whitespace-nowrap"
                >
                  Finish
                </button>
              </div>
            </div>
          )}

          {item.bucket === 'watching' && item.mediaType === 'movie' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-zinc-300">
                <span>Progress</span>
                <span className="text-amber-400">{moviePct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={99}
                value={moviePct}
                aria-label={`${item.title} watch progress percentage`}
                onChange={(e) => setMoviePct(Number(e.target.value))}
                onMouseUp={commitMovieSlider}
                onTouchEnd={commitMovieSlider}
                onKeyUp={commitMovieSlider}
                className="w-full accent-amber-400 cursor-pointer h-2 bg-white/[0.08] rounded-lg"
              />
              <button
                type="button"
                disabled={busyAction}
                onClick={() => handleMove('watched')}
                className="w-full min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-emerald-500 px-3 text-xs font-semibold text-zinc-950 hover:brightness-105 active:scale-[0.98] disabled:opacity-60 shadow-sm shadow-emerald-500/20 transition-all whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mark Watched
              </button>
            </div>
          )}

          {item.bucket === 'waiting' && (
            <div className="space-y-2">
              <p className="text-xs text-zinc-300 line-clamp-2">
                {item.mediaType === 'tv'
                  ? `Caught up at S${pad2(item.currentSeason)} E${pad2(item.currentEpisode)}${
                      item.seriesStatus ? ` · ${item.seriesStatus}` : ''
                    }`
                  : item.sequelInfo || item.collectionName || 'Monitoring for sequel'}
              </p>
              {(upcomingRelease || item.nextReleaseLabel) && (
                <div className="flex items-start gap-1.5 text-xs leading-relaxed text-zinc-200">
                  <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <p className="min-w-0 break-words">
                    <span className="text-zinc-400">
                      {item.mediaType === 'tv' ? 'Next: ' : 'Sequel: '}
                    </span>
                    {item.nextReleaseLabel && (
                      <span className="font-medium text-zinc-100">{item.nextReleaseLabel}</span>
                    )}
                    {upcomingRelease ? (
                      <>
                        {item.nextReleaseLabel && <span aria-hidden="true"> · </span>}
                        <span className="font-mono tabular-nums text-zinc-300">
                          {upcomingRelease.formattedDate}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span
                          className={`font-mono tabular-nums font-medium ${
                            upcomingRelease.isTodayOrPast ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {upcomingRelease.countdown}
                        </span>
                      </>
                    ) : (
                      <>
                        {item.nextReleaseLabel && <span aria-hidden="true"> · </span>}
                        <span className="text-zinc-400">Date TBA</span>
                      </>
                    )}
                  </p>
                </div>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleMove('watching')}
                  className={`flex-1 min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-all whitespace-nowrap ${
                    item.hasNewRelease
                      ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-zinc-950 hover:brightness-105 shadow-sm shadow-amber-500/20'
                      : 'glass-subtle text-zinc-200 hover:bg-white/[0.09]'
                  }`}
                >
                  <Play className="w-3 h-3" />
                  Move to Watching
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleMove('up_next')}
                  className="min-h-[40px] px-2.5 rounded-xl glass-subtle text-xs font-medium text-zinc-300 hover:bg-white/[0.09] transition-colors whitespace-nowrap"
                >
                  Up Next
                </button>
              </div>
            </div>
          )}

          {item.bucket === 'up_next' && (
            <div className="space-y-2">
              {item.sequelInfo ? (
                <p className="text-xs text-zinc-400 line-clamp-1">{item.sequelInfo}</p>
              ) : item.mediaType === 'tv' && item.seasonsMap.length > 0 ? (
                <p className="text-xs text-zinc-400 font-mono">
                  {item.seasonsMap.length} {item.seasonsMap.length === 1 ? 'season' : 'seasons'} ·{' '}
                  {totalEps} eps
                </p>
              ) : null}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleMove('watching')}
                  className="flex-1 min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3 text-xs font-semibold text-zinc-950 hover:brightness-105 shadow-sm shadow-amber-500/20 transition-all whitespace-nowrap"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  Start Watching
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleMove('watched')}
                  className="min-h-[40px] px-3 rounded-xl glass-subtle text-xs font-medium text-zinc-300 hover:text-emerald-300 hover:border-emerald-400/40 transition-colors whitespace-nowrap"
                >
                  Watched
                </button>
              </div>
            </div>
          )}

          {item.bucket === 'watched' && (
            <div className="space-y-2">
              {item.sequelInfo && (
                <p className="text-xs text-zinc-400 line-clamp-1">{item.sequelInfo}</p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleRewatch}
                  className="min-h-[40px] px-3 rounded-xl glass-subtle text-xs font-medium text-zinc-200 hover:text-amber-300 hover:border-amber-400/40 disabled:opacity-60 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                  +1 Rewatch
                </button>
                {item.mediaType === 'tv' && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => onOpenEpisodes(item)}
                    className="min-h-[40px] px-3 rounded-xl glass-subtle text-xs font-medium text-zinc-300 hover:text-zinc-100 hover:border-white/25 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <ListChecks className="w-3.5 h-3.5 text-zinc-400" />
                    Episodes
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Card Tag Assignment Panel */}
      {tagMenuOpen && (
        <div className="rounded-xl glass-subtle p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
              <Tag className="w-3 h-3 text-amber-400" />
              Quick Tags
            </span>
            <button
              type="button"
              onClick={() => setTagMenuOpen(false)}
              className="text-xs text-zinc-400 hover:text-zinc-200"
            >
              Done
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {tagOptions.map((tag) => {
              const active = itemTags.some((t) => t.toLowerCase() === tag.toLowerCase());
              return (
                <button
                  key={tag}
                  type="button"
                  disabled={savingTags}
                  onClick={() => handleToggleTag(tag)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                      : 'glass-input text-zinc-300 hover:border-white/20'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
          <form onSubmit={handleCreateAndAttachTag} className="flex gap-1.5">
            <input
              type="text"
              maxLength={30}
              value={newTagInput}
              onChange={(e) => setNewTagInput(e.target.value)}
              placeholder="Add custom tag..."
              className="flex-1 h-8 px-2.5 rounded-lg glass-input text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={savingTags || !newTagInput.trim()}
              className="min-h-[32px] px-2.5 rounded-lg glass-input hover:bg-white/[0.09] disabled:opacity-50 text-xs font-medium text-zinc-200"
            >
              Add
            </button>
          </form>
        </div>
      )}

      {/* Inline Memory Note separated by clean hairline divider */}
      <div className="border-t border-white/[0.07] pt-2.5">
        {editingNote ? (
          <div className="space-y-2">
            <input
              type="text"
              value={noteDraft}
              autoFocus
              maxLength={1000}
              onChange={(e) => setNoteDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitNote();
                } else if (e.key === 'Escape') {
                  setNoteDraft(item.memoryNote);
                  setEditingNote(false);
                }
              }}
              placeholder="Timestamp, episode cue, or reminder..."
              className="w-full bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                disabled={savingNote}
                onClick={() => {
                  setNoteDraft(item.memoryNote);
                  setEditingNote(false);
                }}
                className="min-h-[32px] px-2.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                Cancel
              </button>
              <button
                type="button"
                disabled={savingNote}
                onClick={commitNote}
                className="min-h-[32px] px-2.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs font-medium text-amber-300 hover:bg-amber-500/25 flex items-center gap-1"
              >
                <Check className="w-3 h-3" />
                {savingNote ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => setEditingNote(true)}
              className="text-left flex-1 min-h-[28px] flex items-center text-xs leading-relaxed"
            >
              {item.memoryNote ? (
                <span className="text-zinc-300">{item.memoryNote}</span>
              ) : (
                <span className="text-zinc-500 italic">Add memory note...</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setEditingNote(true)}
              aria-label={`Edit memory note for ${item.title}`}
              className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-200 transition-colors shrink-0"
            >
              <Pencil className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    </article>
  );
});
