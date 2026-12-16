import React, { useRef, useState } from 'react';
import {
  Download,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_CUSTOM_TAGS, DEFAULT_SOURCE_TAGS, MediaItem } from '../types/media';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsDrawerProps {
  open: boolean;
  userEmail: string | null;
  items: MediaItem[];
  sourceTags: string[];
  customTags: string[];
  onClose: () => void;
  onUpdateSourceTags: (tags: string[]) => void;
  onUpdateCustomTags: (tags: string[]) => void;
  onImportBackup: (rawItems: unknown[]) => Promise<{ imported: number; skipped: number }>;
  onLockApp: () => void;
  onSignOut: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  userEmail,
  items,
  sourceTags,
  customTags,
  onClose,
  onUpdateSourceTags,
  onUpdateCustomTags,
  onImportBackup,
  onLockApp,
  onSignOut,
}) => {
  const [newSourceTag, setNewSourceTag] = useState('');
  const [newCustomTag, setNewCustomTag] = useState('');
  const [importStatus, setImportStatus] = useState('');
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleAddSourceTag = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newSourceTag.trim().slice(0, 32);
    if (!cleaned) return;
    if (!sourceTags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      onUpdateSourceTags([...sourceTags, cleaned]);
    }
    setNewSourceTag('');
  };

  const handleRemoveSourceTag = (tag: string) => {
    onUpdateSourceTags(sourceTags.filter((t) => t !== tag));
  };

  const handleAddCustomTag = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newCustomTag.trim().slice(0, 30);
    if (!cleaned) return;
    if (!customTags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      onUpdateCustomTags([...customTags, cleaned]);
    }
    setNewCustomTag('');
  };

  const handleRemoveCustomTag = (tag: string) => {
    onUpdateCustomTags(customTags.filter((t) => t.toLowerCase() !== tag.toLowerCase()));
  };

  const handleExport = () => {
    const cleanItems = items.map((item) => ({
      ...item,
      completedAt:
        typeof item.completedAt === 'number'
          ? new Date(item.completedAt).toISOString()
          : item.completedAt,
      updatedAt:
        typeof item.updatedAt === 'number'
          ? new Date(item.updatedAt).toISOString()
          : item.updatedAt,
    }));

    const blob = new Blob([JSON.stringify(cleanItems, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `watchvault-backup-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportStatus('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.items)
        ? parsed.items
        : null;
      if (!list) {
        setImportStatus('Invalid JSON format: expected an array of WatchVault items.');
        return;
      }
      const { imported, skipped } = await onImportBackup(list);
      setImportStatus(
        `Restored ${imported} ${imported === 1 ? 'item' : 'items'}${
          skipped > 0 ? ` (${skipped} skipped)` : ''
        }.`
      );
    } catch (err: any) {
      setImportStatus(err?.message || 'Failed to parse backup file.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-md h-full bg-[#111114] border-l border-zinc-800 flex flex-col">
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="font-display font-semibold text-base text-zinc-50">Settings & Backup</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-7">
          {/* Security & PWA */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-zinc-400">App & Security</h3>
            <div className="rounded-2xl bg-[#0b0b0e] border border-zinc-800 p-4 space-y-3">
              {userEmail && (
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-800/80">
                  <div className="min-w-0">
                    <p className="text-xs text-zinc-400">Cloud Sync Account</p>
                    <p className="text-sm font-medium text-zinc-100 truncate">{userEmail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="min-h-[38px] px-3 rounded-xl border border-zinc-800 text-xs text-zinc-300 hover:text-zinc-50 hover:bg-zinc-800 flex items-center gap-1.5 shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLockApp();
                }}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-zinc-900 border border-zinc-700 text-sm font-medium text-zinc-100 hover:bg-zinc-800 transition-colors"
              >
                <Lock className="w-4 h-4 text-amber-400" />
                Lock App
              </button>

              <PWAInstallButton variant="full" />
            </div>
          </section>

          {/* Custom Tags Manager */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-400 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-amber-400" />
                Custom Media Tags
              </h3>
              <button
                type="button"
                onClick={() => onUpdateCustomTags([...DEFAULT_CUSTOM_TAGS])}
                className="text-xs text-zinc-400 hover:text-zinc-200 flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Reset defaults
              </button>
            </div>
            <div className="rounded-2xl bg-[#0b0b0e] border border-zinc-800 p-4 space-y-3">
              <p className="text-xs text-zinc-400 leading-relaxed">
                Manage custom tags for filtering across all tabs and quick card tagging.
              </p>
              <div className="flex flex-wrap gap-2">
                {customTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomTag(tag)}
                      aria-label={`Remove ${tag} custom tag`}
                      className="text-zinc-500 hover:text-rose-400"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
                {customTags.length === 0 && (
                  <p className="text-xs text-zinc-500 italic">No custom tag presets saved.</p>
                )}
              </div>
              <form onSubmit={handleAddCustomTag} className="flex gap-2">
                <input
                  type="text"
                  maxLength={30}
                  value={newCustomTag}
                  onChange={(e) => setNewCustomTag(e.target.value)}
                  placeholder="New tag (e.g. Sci-Fi, 4K, Cozy)"
                  className="flex-1 h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 hover:bg-amber-500/25 text-xs font-medium text-amber-300 flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </form>
            </div>
          </section>

          {/* Source Tag Presets */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-400">Source Tag Presets</h3>
              <button
                type="button"
                onClick={() => onUpdateSourceTags([...DEFAULT_SOURCE_TAGS])}
                className="text-xs text-zinc-400 hover:text-zinc-200 flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Reset defaults
              </button>
            </div>
            <div className="rounded-2xl bg-[#0b0b0e] border border-zinc-800 p-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                {sourceTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSourceTag(tag)}
                      aria-label={`Remove ${tag} tag`}
                      className="text-zinc-500 hover:text-rose-400"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
              <form onSubmit={handleAddSourceTag} className="flex gap-2">
                <input
                  type="text"
                  maxLength={32}
                  value={newSourceTag}
                  onChange={(e) => setNewSourceTag(e.target.value)}
                  placeholder="Add source (e.g. Tablet, TV)"
                  className="flex-1 h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </form>
            </div>
          </section>

          {/* Data Portability */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-zinc-400">Backup & Restore</h3>
            <div className="rounded-2xl bg-[#0b0b0e] border border-zinc-800 p-4 space-y-3">
              <p className="text-xs text-zinc-400 leading-relaxed">
                Export all {items.length} tracked {items.length === 1 ? 'item' : 'items'} as a portable JSON file, or restore a backup safely by TMDB ID.
              </p>

              <button
                type="button"
                onClick={handleExport}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-zinc-900 border border-zinc-700 text-sm font-medium text-zinc-100 hover:bg-zinc-800 transition-colors"
              >
                <Download className="w-4 h-4 text-emerald-400" />
                Export Full Backup (.json)
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-zinc-900 border border-zinc-700 text-sm font-medium text-zinc-100 hover:bg-zinc-800 disabled:opacity-60 transition-colors"
              >
                <Upload className="w-4 h-4 text-amber-400" />
                {importing ? 'Importing Backup...' : 'Import Backup (.json)'}
              </button>

              {importStatus && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
                  {importStatus}
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
