import React, { useState } from 'react';
import { Loader2, Plus, Trash2, X } from 'lucide-react';
import {
  MediaBucket,
  MediaCategory,
  MediaItem,
  SeasonMapEntry,
} from '../types/media';
import { PosterImage } from './PosterImage';
import { MaasaiBeadDivider } from './KenyanMotifs';

export interface MediaFormDraft {
  mode: 'create' | 'edit';
  existingItem?: MediaItem;
  tmdbId: number;
  mediaType: 'movie' | 'tv';
  category: MediaCategory;
  title: string;
  posterPath: string;
  releaseYear: string;
  bucket: MediaBucket;
  currentSeason: number;
  currentEpisode: number;
  seasonsMap: SeasonMapEntry[];
  seriesStatus: string;
  collectionId: number | null;
  collectionName: string | null;
  sequelInfo: string | null;
  memoryNote: string;
  sourceTag: string;
  customTags: string[];
  nextReleaseDate?: string | null;
  nextReleaseLabel?: string | null;
  rewatchCount?: number;
}

interface MediaFormModalProps {
  draft: MediaFormDraft;
  sourceTags: string[];
  availableCustomTags: string[];
  onClose: () => void;
  onSubmit: (values: {
    category: MediaCategory;
    bucket: MediaBucket;
    currentSeason: number;
    currentEpisode: number;
    memoryNote: string;
    sourceTag: string;
    customTags: string[];
    rewatchCount?: number;
  }) => Promise<void>;
  onDelete?: (item: MediaItem) => Promise<void>;
}

const CATEGORIES: MediaCategory[] = ['Movie', 'TV Show', 'Animation'];
const BUCKETS: Array<{ id: MediaBucket; label: string }> = [
  { id: 'watching', label: 'Watching' },
  { id: 'waiting', label: 'Waiting' },
  { id: 'up_next', label: 'Up Next' },
  { id: 'watched', label: 'Watched' },
];

export const MediaFormModal: React.FC<MediaFormModalProps> = ({
  draft,
  sourceTags,
  availableCustomTags,
  onClose,
  onSubmit,
  onDelete,
}) => {
  const [category, setCategory] = useState<MediaCategory>(draft.category);
  const [bucket, setBucket] = useState<MediaBucket>(draft.bucket);
  const [currentSeason, setCurrentSeason] = useState<number>(draft.currentSeason);
  const [currentEpisode, setCurrentEpisode] = useState<number>(draft.currentEpisode);
  const [memoryNote, setMemoryNote] = useState<string>(draft.memoryNote);
  const [sourceTag, setSourceTag] = useState<string>(draft.sourceTag);
  const [customTags, setCustomTags] = useState<string[]>(draft.customTags || []);
  const [rewatchCount, setRewatchCount] = useState<number>(
    Math.max(0, Math.min(500, Math.floor(draft.rewatchCount ?? 0)))
  );
  const [newTagText, setNewTagText] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  const allTagOptions = Array.from(new Set([...availableCustomTags, ...customTags]));

  const toggleCustomTag = (tag: string) => {
    const exists = customTags.some((t) => t.toLowerCase() === tag.toLowerCase());
    if (exists) {
      setCustomTags(customTags.filter((t) => t.toLowerCase() !== tag.toLowerCase()));
    } else if (customTags.length < 15) {
      setCustomTags([...customTags, tag]);
    }
  };

  const handleAddInlineTag = () => {
    const cleaned = newTagText.trim().slice(0, 30);
    if (!cleaned) return;
    if (!customTags.some((t) => t.toLowerCase() === cleaned.toLowerCase()) && customTags.length < 15) {
      setCustomTags([...customTags, cleaned]);
    }
    setNewTagText('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSubmit({
        category,
        bucket,
        currentSeason,
        currentEpisode,
        memoryNote: memoryNote.trim(),
        sourceTag,
        customTags,
        rewatchCount,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!draft.existingItem || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(draft.existingItem);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not remove item.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-md sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl glass-panel-elevated">
        <div className="sticky top-0 z-10 glass-bar border-b border-white/[0.08]">
          <div className="px-5 py-4 flex items-center justify-between">
            <h2 className="font-display font-semibold text-base text-zinc-50">
              {draft.mode === 'create' ? 'Add to WatchVault' : 'Edit Title'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <MaasaiBeadDivider className="w-full h-[2px] opacity-75" />
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-5">
          <div className="flex gap-3.5 items-start">
            <PosterImage
              posterPath={draft.posterPath}
              title={draft.title}
              category={category}
              className="w-16 h-24"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="font-display font-semibold text-base text-zinc-50 leading-snug">
                {draft.title}
              </h3>
              <p className="text-xs text-zinc-400">
                {draft.releaseYear || 'TBA'}
                {draft.seriesStatus ? ` · ${draft.seriesStatus}` : ''}
                {draft.mediaType === 'tv' && draft.seasonsMap.length > 0
                  ? ` · ${draft.seasonsMap.length} ${
                      draft.seasonsMap.length === 1 ? 'Season' : 'Seasons'
                    }`
                  : ''}
              </p>
              {draft.sequelInfo && (
                <p className="text-xs text-amber-300/90 pt-0.5">{draft.sequelInfo}</p>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Category Override */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-zinc-400">Category</label>
            <div className="grid grid-cols-3 gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[40px] rounded-xl text-xs font-medium border transition-colors ${
                    category === cat
                      ? 'bg-amber-500/20 border-amber-400/55 text-amber-300'
                      : 'glass-subtle text-zinc-300 hover:border-white/20'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Bucket */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-zinc-400">Status Bucket</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {BUCKETS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBucket(b.id)}
                  className={`min-h-[40px] rounded-xl text-xs font-medium border transition-colors ${
                    bucket === b.id
                      ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                      : 'glass-subtle text-zinc-300 hover:border-white/20'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          {/* Season/Episode or Movie % */}
          {draft.mediaType === 'tv' && (bucket === 'watching' || bucket === 'waiting') && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-400">Season</label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(500, draft.seasonsMap.length || 50)}
                  value={currentSeason}
                  onChange={(e) => setCurrentSeason(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full h-10 px-3 rounded-xl glass-input font-mono text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-400">Episode</label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={currentEpisode}
                  onChange={(e) => setCurrentEpisode(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-10 px-3 rounded-xl glass-input font-mono text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>
          )}

          {draft.mediaType === 'movie' && bucket === 'watching' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-400">Watch Progress</span>
                <span className="font-mono text-amber-400">{currentEpisode}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={99}
                value={Math.min(99, Math.max(0, currentEpisode))}
                onChange={(e) => setCurrentEpisode(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          )}

          {bucket === 'watched' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-400">
                Rewatch Count
              </label>
              <input
                type="number"
                min={0}
                max={500}
                value={rewatchCount}
                onChange={(e) =>
                  setRewatchCount(Math.max(0, Math.min(500, Math.floor(Number(e.target.value) || 0))))
                }
                className="w-full h-10 px-3 rounded-xl glass-input font-mono text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
              />
            </div>
          )}

          {/* Source Tag */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-zinc-400">
              Source Tag <span className="text-zinc-500">(optional)</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSourceTag('')}
                className={`min-h-[36px] px-3 rounded-xl text-xs border transition-colors ${
                  sourceTag === ''
                    ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-medium'
                    : 'glass-subtle text-zinc-400 hover:text-zinc-200'
                }`}
              >
                None
              </button>
              {sourceTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSourceTag(tag)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs border transition-colors ${
                    sourceTag === tag
                      ? 'bg-amber-500/20 border-amber-400/55 text-amber-300 font-medium'
                      : 'glass-subtle text-zinc-300 hover:border-white/20'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Tags */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-zinc-400">
              Custom Tags <span className="text-zinc-500">(multi-select)</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {allTagOptions.map((tag) => {
                const active = customTags.some((t) => t.toLowerCase() === tag.toLowerCase());
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleCustomTag(tag)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs border transition-colors ${
                      active
                        ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                        : 'glass-subtle text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                maxLength={30}
                value={newTagText}
                onChange={(e) => setNewTagText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddInlineTag();
                  }
                }}
                placeholder="Add custom tag..."
                className="flex-1 h-9 px-3 rounded-xl glass-input text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={handleAddInlineTag}
                className="min-h-[36px] px-3 rounded-xl glass-subtle hover:bg-white/[0.09] text-xs font-medium text-zinc-200 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </div>

          {/* Memory Note */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-400">Memory Note</label>
            <textarea
              rows={2}
              maxLength={1000}
              value={memoryNote}
              onChange={(e) => setMemoryNote(e.target.value)}
              placeholder='e.g. "Stopped at 28:40 right after the bridge ambush"'
              className="w-full p-3 rounded-xl glass-input text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400 resize-none"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            {draft.mode === 'edit' && draft.existingItem && onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDelete}
                    className="min-h-[44px] px-3 rounded-xl bg-rose-500/20 border border-rose-500/45 text-xs font-semibold text-rose-200 hover:bg-rose-500/30"
                  >
                    Confirm Remove
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] px-2.5 text-xs text-zinc-400 hover:text-zinc-200"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[44px] px-3 rounded-xl glass-subtle text-xs font-medium text-rose-400 hover:bg-rose-500/15 hover:border-rose-500/35 flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )
            ) : (
              <div />
            )}

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-6 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-sm font-semibold text-zinc-950 hover:brightness-105 disabled:opacity-60 shadow-lg shadow-amber-500/20 flex items-center gap-2 transition-all"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {draft.mode === 'create' ? 'Save to Vault' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
