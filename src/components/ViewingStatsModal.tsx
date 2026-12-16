import React, { useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Film, Layers, Tag, Tv, X } from 'lucide-react';
import { MediaCategory, MediaItem } from '../types/media';
import { MaasaiBeadDivider } from './KenyanMotifs';

type Timeframe = 'all' | 'year' | '30d';

interface ViewingStatsModalProps {
  open: boolean;
  items: MediaItem[];
  onClose: () => void;
  onSelectTagFilter: (tag: string) => void;
  onSelectSourceFilter: (source: string) => void;
}

const CATEGORY_META: Record<
  MediaCategory,
  { color: string; stroke: string; textClass: string; barClass: string }
> = {
  Movie: {
    color: '#e11d48',
    stroke: '#e11d48',
    textClass: 'text-rose-400',
    barClass: 'bg-rose-500',
  },
  'TV Show': {
    color: '#f59e0b',
    stroke: '#f59e0b',
    textClass: 'text-amber-400',
    barClass: 'bg-amber-400',
  },
  Animation: {
    color: '#10b981',
    stroke: '#10b981',
    textClass: 'text-emerald-400',
    barClass: 'bg-emerald-400',
  },
};

function toMs(val: string | number | null | undefined): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  const parsed = Date.parse(val);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function getWatchedEpisodesForItem(item: MediaItem): number {
  if (item.mediaType !== 'tv') return 0;
  const seasons = item.seasonsMap || [];
  if (seasons.length === 0) {
    return Math.max(0, item.currentEpisode || 0);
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
  if (item.bucket === 'watched' && totalEps > watchedEps) {
    return totalEps;
  }
  return Math.max(0, watchedEps);
}

function getWatchingProgressPct(item: MediaItem): number {
  if (item.mediaType === 'movie') {
    return Math.min(99, Math.max(0, item.currentEpisode || 0));
  }
  const seasons = item.seasonsMap || [];
  if (seasons.length === 0) return 0;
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
  if (totalEps <= 0) return 0;
  return Math.min(100, Math.round((watchedEps / totalEps) * 100));
}

export const ViewingStatsModal: React.FC<ViewingStatsModalProps> = ({
  open,
  items,
  onClose,
  onSelectTagFilter,
  onSelectSourceFilter,
}) => {
  const [timeframe, setTimeframe] = useState<Timeframe>('all');
  const [activeCategory, setActiveCategory] = useState<MediaCategory | null>(null);
  const [activeMonthKey, setActiveMonthKey] = useState<string | null>(null);

  const stats = useMemo(() => {
    const now = new Date();
    const nowMs = now.getTime();
    const thirtyDaysAgoMs = nowMs - 30 * 24 * 60 * 60 * 1000;
    const yearStartMs = new Date(now.getFullYear(), 0, 1).getTime();

    const inTimeframe = (ms: number) => {
      if (timeframe === 'all') return true;
      if (ms <= 0) return false;
      return timeframe === '30d' ? ms >= thirtyDaysAgoMs : ms >= yearStartMs;
    };

    const scopedItems =
      timeframe === 'all'
        ? items
        : items.filter((item) => {
            const stamp =
              item.bucket === 'watched'
                ? toMs(item.completedAt) || toMs(item.updatedAt)
                : toMs(item.updatedAt);
            return inTimeframe(stamp);
          });

    const watchedInScope = items.filter((item) => {
      if (item.bucket !== 'watched') return false;
      const completedMs = toMs(item.completedAt) || toMs(item.updatedAt);
      return inTimeframe(completedMs);
    });

    const bucketCounts = {
      watching: 0,
      waiting: 0,
      up_next: 0,
      watched: 0,
    };
    for (const item of scopedItems) {
      bucketCounts[item.bucket] += 1;
    }

    const totalEpisodesLogged = scopedItems.reduce(
      (sum, item) => sum + getWatchedEpisodesForItem(item),
      0
    );

    const activeWatching = items.filter((i) => i.bucket === 'watching');
    const avgWatchingPct =
      activeWatching.length > 0
        ? Math.round(
            activeWatching.reduce((sum, i) => sum + getWatchingProgressPct(i), 0) /
              activeWatching.length
          )
        : 0;

    // Category breakdown
    const catCounts: Record<MediaCategory, number> = {
      Movie: 0,
      'TV Show': 0,
      Animation: 0,
    };
    for (const item of scopedItems) {
      catCounts[item.category] = (catCounts[item.category] || 0) + 1;
    }
    const categoryRows = (['Movie', 'TV Show', 'Animation'] as MediaCategory[]).map((cat) => {
      const count = catCounts[cat];
      const pct = scopedItems.length > 0 ? Math.round((count / scopedItems.length) * 100) : 0;
      return { category: cat, count, pct };
    });

    // Last 6 months completion velocity
    const months: Array<{
      key: string;
      label: string;
      fullLabel: string;
      count: number;
      titles: string[];
    }> = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months.push({
        key,
        label: d.toLocaleDateString('en-US', { month: 'short' }),
        fullLabel: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        count: 0,
        titles: [],
      });
    }
    const monthLookup = new Map(months.map((m) => [m.key, m]));
    for (const item of items) {
      if (item.bucket !== 'watched') continue;
      const ms = toMs(item.completedAt) || toMs(item.updatedAt);
      if (!ms || !inTimeframe(ms)) continue;
      const d = new Date(ms);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthLookup.get(key);
      if (bucket) {
        bucket.count += 1;
        if (bucket.titles.length < 3) bucket.titles.push(item.title);
      }
    }
    const maxMonthCount = Math.max(1, ...months.map((m) => m.count));

    // Top custom tags & sources
    const tagMap = new Map<string, number>();
    const sourceMap = new Map<string, number>();
    for (const item of scopedItems) {
      for (const tag of item.customTags || []) {
        tagMap.set(tag, (tagMap.get(tag) || 0) + 1);
      }
      if (item.sourceTag) {
        sourceMap.set(item.sourceTag, (sourceMap.get(item.sourceTag) || 0) + 1);
      }
    }
    const topTags = Array.from(tagMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
    const topSources = Array.from(sourceMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const completionRate =
      items.length > 0
        ? Math.round((items.filter((i) => i.bucket === 'watched').length / items.length) * 100)
        : 0;

    const totalRewatches = items.reduce(
      (sum, item) => sum + Math.max(0, item.rewatchCount ?? 0),
      0
    );

    return {
      scopedCount: scopedItems.length,
      watchedCount: watchedInScope.length,
      completionRate,
      totalRewatches,
      bucketCounts,
      totalEpisodesLogged,
      activeWatchingCount: activeWatching.length,
      avgWatchingPct,
      categoryRows,
      months,
      maxMonthCount,
      topTags,
      topSources,
    };
  }, [items, timeframe]);

  if (!open) return null;

  const selectedMonth =
    stats.months.find((m) => m.key === activeMonthKey) ||
    [...stats.months].reverse().find((m) => m.count > 0) ||
    stats.months[stats.months.length - 1];

  const highlightedCategoryRow = activeCategory
    ? stats.categoryRows.find((r) => r.category === activeCategory) || null
    : null;

  // Donut SVG arc math (r = 52, circumference = 2 * pi * 52)
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-md sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="viewing-stats-title"
    >
      <div className="w-full sm:max-w-3xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl glass-panel-elevated">
        <div className="sticky top-0 z-10 glass-bar border-b border-white/[0.08]">
          <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl glass-subtle flex items-center justify-center">
                <BarChart3 className="w-4 h-4 text-amber-400" />
              </div>
              <div>
                <h2
                  id="viewing-stats-title"
                  className="font-display font-semibold text-base text-zinc-50"
                >
                  Viewing Insights
                </h2>
                <p className="text-xs text-zinc-400">
                  Live library totals and completion pace
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div
                className="flex items-center gap-1 p-1 rounded-xl glass-subtle"
                role="group"
                aria-label="Statistics timeframe"
              >
                {(
                  [
                    { id: 'all', label: 'All Time' },
                    { id: 'year', label: 'This Year' },
                    { id: '30d', label: '30 Days' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTimeframe(opt.id)}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      timeframe === opt.id
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'text-zinc-300 hover:text-zinc-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close viewing insights"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <MaasaiBeadDivider className="w-full h-[2px] opacity-80" />
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {items.length === 0 || stats.scopedCount === 0 ? (
            <div className="py-12 text-center space-y-3">
              <div className="mx-auto w-12 h-12 rounded-2xl glass-subtle flex items-center justify-center">
                <Film className="w-5 h-5 text-amber-400" />
              </div>
              <h3 className="font-display font-semibold text-base text-zinc-100">
                {items.length === 0
                  ? 'No viewing activity tracked yet'
                  : 'No activity in this timeframe'}
              </h3>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
                {items.length === 0
                  ? 'Add Movies, TV Shows, or Animations via search to unlock completion trends and episode analytics.'
                  : 'Switch back to All Time to inspect your full WatchVault history.'}
              </p>
              <button
                type="button"
                onClick={items.length === 0 ? onClose : () => setTimeframe('all')}
                className="mt-2 min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-xs font-semibold text-zinc-950 hover:brightness-105"
              >
                {items.length === 0 ? 'Back to Library' : 'Show All Time'}
              </button>
            </div>
          ) : (
            <>
              {/* 4-Column KPI Strip with clean hairline dividers */}
              <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] border-y border-white/[0.08] py-3">
                <div className="px-3 py-2 space-y-1">
                  <p className="text-xs text-zinc-400 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-amber-400" />
                    Titles in Scope
                  </p>
                  <p className="font-mono text-2xl font-bold text-zinc-50 tabular-nums">
                    {stats.scopedCount}
                  </p>
                  <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                    {stats.bucketCounts.watching} watching · {stats.bucketCounts.up_next} queued
                  </p>
                </div>

                <div className="px-3 py-2 space-y-1">
                  <p className="text-xs text-zinc-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    Watched
                  </p>
                  <p className="font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                    {stats.watchedCount}
                  </p>
                  <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                    {stats.completionRate}% overall
                    {stats.totalRewatches > 0 ? ` · ${stats.totalRewatches} rewatches` : ' completion'}
                  </p>
                </div>

                <div className="px-3 py-2 space-y-1">
                  <p className="text-xs text-zinc-400 flex items-center gap-1.5">
                    <Tv className="w-3.5 h-3.5 text-amber-400" />
                    Episodes Logged
                  </p>
                  <p className="font-mono text-2xl font-bold text-amber-300 tabular-nums">
                    {stats.totalEpisodesLogged}
                  </p>
                  <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                    {stats.bucketCounts.waiting} returning / waiting
                  </p>
                </div>

                <div className="px-3 py-2 space-y-1">
                  <p className="text-xs text-zinc-400">Active Pace</p>
                  <p className="font-mono text-2xl font-bold text-rose-400 tabular-nums">
                    {stats.avgWatchingPct}%
                  </p>
                  <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                    across {stats.activeWatchingCount} active{' '}
                    {stats.activeWatchingCount === 1 ? 'title' : 'titles'}
                  </p>
                </div>
              </div>

              {/* Dual-Column Visualizations */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
                {/* Category Mix Donut */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-semibold text-sm text-zinc-100">
                      Category Mix
                    </h3>
                    <span className="text-xs text-zinc-400 font-mono tabular-nums">
                      {stats.scopedCount} total
                    </span>
                  </div>

                  <div className="flex items-center gap-5">
                    <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                      <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90">
                        <circle
                          cx="64"
                          cy="64"
                          r={radius}
                          fill="none"
                          stroke="rgba(255,255,255,0.06)"
                          strokeWidth="14"
                        />
                        {stats.categoryRows.map((row) => {
                          if (row.count === 0) return null;
                          const dashLength = (row.count / stats.scopedCount) * circumference;
                          const offset = runningOffset;
                          runningOffset += dashLength;
                          const dimmed = activeCategory && activeCategory !== row.category;
                          return (
                            <circle
                              key={row.category}
                              cx="64"
                              cy="64"
                              r={radius}
                              fill="none"
                              stroke={CATEGORY_META[row.category].stroke}
                              strokeWidth={activeCategory === row.category ? 16 : 14}
                              strokeDasharray={`${Math.max(dashLength - 2, 1)} ${circumference}`}
                              strokeDashoffset={-offset}
                              strokeLinecap="butt"
                              opacity={dimmed ? 0.35 : 0.95}
                              className="cursor-pointer transition-all duration-150"
                              onMouseEnter={() => setActiveCategory(row.category)}
                              onMouseLeave={() => setActiveCategory(null)}
                              onClick={() =>
                                setActiveCategory((prev) =>
                                  prev === row.category ? null : row.category
                                )
                              }
                            />
                          );
                        })}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                        <span className="font-mono text-lg font-bold text-zinc-50 tabular-nums">
                          {highlightedCategoryRow
                            ? `${highlightedCategoryRow.pct}%`
                            : stats.scopedCount}
                        </span>
                        <span className="text-[10px] text-zinc-400">
                          {highlightedCategoryRow ? highlightedCategoryRow.category : 'Titles'}
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 space-y-2.5">
                      {stats.categoryRows.map((row) => {
                        const meta = CATEGORY_META[row.category];
                        const isSelected = activeCategory === row.category;
                        return (
                          <button
                            key={row.category}
                            type="button"
                            onMouseEnter={() => setActiveCategory(row.category)}
                            onMouseLeave={() => setActiveCategory(null)}
                            onClick={() =>
                              setActiveCategory((prev) =>
                                prev === row.category ? null : row.category
                              )
                            }
                            className={`w-full text-left py-1.5 px-2.5 rounded-xl transition-colors ${
                              isSelected ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-medium text-zinc-200 flex items-center gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                                  style={{ backgroundColor: meta.color }}
                                />
                                {row.category}
                              </span>
                              <span className={`font-mono tabular-nums ${meta.textClass}`}>
                                {row.count} · {row.pct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${meta.barClass} transition-all duration-150`}
                                style={{ width: `${row.pct}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* 6-Month Completions Velocity */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-semibold text-sm text-zinc-100">
                      Monthly Completions
                    </h3>
                    <span className="text-xs text-emerald-400 font-mono tabular-nums">
                      {selectedMonth.fullLabel} · {selectedMonth.count}
                    </span>
                  </div>

                  <div className="h-36 flex items-end justify-between gap-2 pt-4 border-b border-white/[0.08] pb-2">
                    {stats.months.map((m) => {
                      const heightPct =
                        m.count > 0 ? Math.max(14, Math.round((m.count / stats.maxMonthCount) * 100)) : 4;
                      const isSelected = selectedMonth.key === m.key;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onMouseEnter={() => setActiveMonthKey(m.key)}
                          onFocus={() => setActiveMonthKey(m.key)}
                          onClick={() => setActiveMonthKey(m.key)}
                          className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group"
                          aria-label={`${m.fullLabel}: ${m.count} completed`}
                        >
                          <span
                            className={`text-[11px] font-mono tabular-nums transition-colors ${
                              isSelected ? 'text-emerald-300 font-semibold' : 'text-zinc-500'
                            }`}
                          >
                            {m.count}
                          </span>
                          <div className="w-full max-w-[34px] flex-1 flex items-end">
                            <div
                              className={`w-full rounded-t-lg transition-all duration-150 ${
                                m.count === 0
                                  ? 'bg-white/[0.07]'
                                  : isSelected
                                  ? 'bg-gradient-to-t from-emerald-500 to-amber-400'
                                  : 'bg-emerald-500/75 group-hover:bg-emerald-400'
                              }`}
                              style={{ height: `${heightPct}%` }}
                            />
                          </div>
                          <span
                            className={`text-[11px] ${
                              isSelected ? 'text-zinc-100 font-medium' : 'text-zinc-400'
                            }`}
                          >
                            {m.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-xs text-zinc-400 truncate">
                    {selectedMonth.titles.length > 0
                      ? `Finished: ${selectedMonth.titles.join(' · ')}`
                      : `No titles marked Watched in ${selectedMonth.fullLabel}.`}
                  </p>
                </section>
              </div>

              {/* Top Custom Tags & Sources */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-white/[0.08]">
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-semibold text-sm text-zinc-100 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-amber-400" />
                      Top Custom Tags
                    </h3>
                    <span className="text-[11px] text-zinc-400">Tap to filter</span>
                  </div>
                  {stats.topTags.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      Attach custom tags on any card to see tag breakdowns here.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {stats.topTags.map((t) => {
                        const pct = Math.round((t.count / stats.scopedCount) * 100);
                        return (
                          <button
                            key={t.name}
                            type="button"
                            onClick={() => {
                              onSelectTagFilter(t.name);
                              onClose();
                            }}
                            className="w-full text-left py-1.5 px-2.5 rounded-xl hover:bg-white/[0.06] transition-colors"
                          >
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="text-zinc-200 font-medium">{t.name}</span>
                              <span className="font-mono text-amber-300 tabular-nums">
                                {t.count}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-500"
                                style={{ width: `${Math.max(8, pct)}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-semibold text-sm text-zinc-100">
                      Viewing Sources
                    </h3>
                    <span className="text-[11px] text-zinc-400">Tap for Up Next</span>
                  </div>
                  {stats.topSources.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      Assign source tags like Laptop or Phone when adding titles.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {stats.topSources.map((s) => {
                        const pct = Math.round((s.count / stats.scopedCount) * 100);
                        return (
                          <button
                            key={s.name}
                            type="button"
                            onClick={() => {
                              onSelectSourceFilter(s.name);
                              onClose();
                            }}
                            className="w-full text-left py-1.5 px-2.5 rounded-xl hover:bg-white/[0.06] transition-colors"
                          >
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="text-zinc-200 font-medium">{s.name}</span>
                              <span className="font-mono text-emerald-300 tabular-nums">
                                {s.count}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-400"
                                style={{ width: `${Math.max(8, pct)}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
