import React, { useEffect, useState } from 'react';
import { Dices, Info, Loader2, Play, X } from 'lucide-react';
import { MediaItem } from '../types/media';
import { MaasaiBeadDivider } from './KenyanMotifs';
import { PosterImage } from './PosterImage';

interface TonightsPickModalProps {
  pick: MediaItem | null;
  candidateCount: number;
  filterSummary: string;
  onClose: () => void;
  onReroll: () => void;
  onStartWatching: (item: MediaItem) => Promise<void>;
  onOpenDetails: (item: MediaItem) => void;
}

function getTotalEpisodes(item: MediaItem): number {
  return (item.seasonsMap || []).reduce((sum, s) => sum + (s.episodeCount || 0), 0);
}

export const TonightsPickModal: React.FC<TonightsPickModalProps> = ({
  pick,
  candidateCount,
  filterSummary,
  onClose,
  onReroll,
  onStartWatching,
  onOpenDetails,
}) => {
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!pick) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pick, onClose]);

  useEffect(() => {
    setStarting(false);
  }, [pick?.id]);

  if (!pick) return null;

  const totalEps = pick.mediaType === 'tv' ? getTotalEpisodes(pick) : 0;
  const itemTags = pick.customTags || [];

  const handleStart = async () => {
    if (starting) return;
    setStarting(true);
    try {
      await onStartWatching(pick);
    } finally {
      setStarting(false);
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
      aria-labelledby="tonights-pick-heading"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl glass-panel-elevated overflow-hidden animate-bucket-enter">
        {/* Sticky Frosted Header */}
        <div className="glass-bar border-b border-white/[0.08]">
          <div className="px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl glass-subtle flex items-center justify-center">
                <Dices className="w-4 h-4 text-amber-400" />
              </div>
              <div>
                <h2
                  id="tonights-pick-heading"
                  className="font-display font-semibold text-base text-zinc-50"
                >
                  Tonight's Pick
                </h2>
                <p className="text-xs text-zinc-400 font-mono tabular-nums">
                  {candidateCount} {candidateCount === 1 ? 'match' : 'matches'}
                  {filterSummary ? ` · ${filterSummary}` : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Tonight's Pick"
              className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <MaasaiBeadDivider className="w-full h-[2px] opacity-80" />
        </div>

        <div key={pick.id} className="p-5 sm:p-6 space-y-5 animate-bucket-enter">
          {/* Spotlight Card Content */}
          <div className="flex gap-4 items-start">
            <PosterImage
              posterPath={pick.posterPath}
              title={pick.title}
              category={pick.category}
              className="w-24 h-36 sm:w-28 sm:h-42 shrink-0"
            />

            <div className="min-w-0 flex-1 space-y-2">
              <h3 className="font-display font-bold text-lg sm:text-xl leading-snug text-zinc-50 text-balance">
                {pick.title}
              </h3>

              {/* Unboxed metadata */}
              <p className="text-xs text-zinc-400 leading-relaxed break-words">
                <span>{pick.category}</span>
                {pick.releaseYear && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">{pick.releaseYear}</span>
                  </>
                )}
                {pick.sourceTag && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-zinc-200">{pick.sourceTag}</span>
                  </>
                )}
                {itemTags.map((tag) => (
                  <React.Fragment key={tag}>
                    <span aria-hidden="true"> · </span>
                    <span className="text-amber-300/90">{tag}</span>
                  </React.Fragment>
                ))}
              </p>

              {pick.mediaType === 'tv' && pick.seasonsMap.length > 0 && (
                <p className="text-xs font-mono text-zinc-400 tabular-nums">
                  {pick.seasonsMap.length}{' '}
                  {pick.seasonsMap.length === 1 ? 'season' : 'seasons'} · {totalEps} eps
                </p>
              )}

              {pick.sequelInfo && (
                <p className="text-xs text-zinc-400 leading-relaxed">{pick.sequelInfo}</p>
              )}

              {pick.memoryNote && (
                <p className="pt-2 border-t border-white/[0.08] text-xs text-zinc-300 leading-relaxed">
                  {pick.memoryNote}
                </p>
              )}
            </div>
          </div>

          {/* Primary & Secondary Actions */}
          <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
            <button
              type="button"
              disabled={starting}
              onClick={handleStart}
              className="w-full min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-sm font-semibold text-zinc-950 hover:brightness-105 active:scale-[0.99] disabled:opacity-60 flex items-center justify-center gap-2 shadow-sm shadow-amber-500/20 transition-all whitespace-nowrap"
            >
              {starting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-zinc-950" />
              )}
              {starting ? 'Moving to Watching...' : 'Start Watching'}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={starting || candidateCount <= 1}
                onClick={onReroll}
                className="min-h-[44px] px-3 rounded-xl glass-subtle text-xs font-medium text-zinc-200 hover:border-amber-400/40 hover:text-amber-300 disabled:opacity-45 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Dices className="w-3.5 h-3.5 text-amber-400" />
                {candidateCount <= 1 ? 'Only 1 Match' : 'Reroll'}
              </button>

              <button
                type="button"
                disabled={starting}
                onClick={() => onOpenDetails(pick)}
                className="min-h-[44px] px-3 rounded-xl glass-subtle text-xs font-medium text-zinc-200 hover:border-white/25 hover:text-zinc-50 disabled:opacity-45 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Info className="w-3.5 h-3.5 text-amber-400" />
                Details & Trailer
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
