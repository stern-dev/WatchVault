import React, { useEffect } from 'react';
import { Tv, X } from 'lucide-react';
import { MediaItem } from '../types/media';
import { MaasaiBeadDivider } from './KenyanMotifs';
import { SeasonEpisodeChecklist } from './SeasonEpisodeChecklist';

interface EpisodeChecklistModalProps {
  item: MediaItem | null;
  isOnline: boolean;
  onClose: () => void;
  onSelectEpisode: (
    item: MediaItem,
    seasonNumber: number,
    episodeNumber: number
  ) => Promise<void>;
}

function pad2(n: number): string {
  return String(Math.max(0, n)).padStart(2, '0');
}

export const EpisodeChecklistModal: React.FC<EpisodeChecklistModalProps> = ({
  item,
  isOnline,
  onClose,
  onSelectEpisode,
}) => {
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-md sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="episode-checklist-title"
    >
      <div className="w-full sm:max-w-xl max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl glass-panel-elevated animate-bucket-enter">
        <div className="sticky top-0 z-10 glass-bar border-b border-white/[0.08]">
          <div className="px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl glass-subtle flex items-center justify-center shrink-0">
                <Tv className="w-4 h-4 text-amber-400" />
              </div>
              <div className="min-w-0">
                <h2
                  id="episode-checklist-title"
                  className="font-display font-semibold text-base text-zinc-50 truncate"
                >
                  {item.title}
                </h2>
                <p className="text-xs font-mono text-zinc-400 tabular-nums">
                  Current: S{pad2(item.currentSeason)} E{pad2(item.currentEpisode)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close episode checklist"
              className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <MaasaiBeadDivider className="w-full h-[2px] opacity-80" />
        </div>

        <div className="p-5">
          <SeasonEpisodeChecklist
            item={item}
            isOnline={isOnline}
            onSelectEpisode={(seasonNum, episodeNum) =>
              onSelectEpisode(item, seasonNum, episodeNum)
            }
          />
        </div>
      </div>
    </div>
  );
};
