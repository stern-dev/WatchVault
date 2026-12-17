import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_CUSTOM_TAGS, DEFAULT_SOURCE_TAGS, MediaItem } from '../types/media';
import { PWAInstallButton } from './PWAInstallButton';
import { MaasaiBeadDivider } from './KenyanMotifs';

interface SettingsDrawerProps {
  open: boolean;
  isOnline: boolean;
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
  onDeleteAccount: (onStep?: (stepLabel: string) => void) => Promise<void>;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  isOnline,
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
  onDeleteAccount,
}) => {
  const [newSourceTag, setNewSourceTag] = useState('');
  const [newCustomTag, setNewCustomTag] = useState('');
  const [importStatus, setImportStatus] = useState('');
  const [importing, setImporting] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [backupDownloaded, setBackupDownloaded] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteStepLabel, setDeleteStepLabel] = useState('');
  const [deleteError, setDeleteError] = useState('');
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

  const openDeleteModal = () => {
    setDeleteConfirmText('');
    setBackupDownloaded(false);
    setDeleteError('');
    setDeleteStepLabel('');
    setDeleteModalOpen(true);
  };

  const closeDeleteModal = () => {
    if (deletingAccount) return;
    setDeleteModalOpen(false);
  };

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline || deletingAccount || deleteConfirmText.trim() !== 'DELETE') return;
    setDeletingAccount(true);
    setDeleteError('');
    setDeleteStepLabel('Preparing account removal...');
    try {
      await onDeleteAccount((stepLabel) => setDeleteStepLabel(stepLabel));
      setDeleteModalOpen(false);
    } catch (err: any) {
      setDeleteError(err?.message || 'Could not delete your account. Please try again.');
    } finally {
      setDeletingAccount(false);
      setDeleteStepLabel('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-md">
      <div className="w-full max-w-md h-full glass-panel-elevated border-l border-white/[0.1] flex flex-col">
        <div className="border-b border-white/[0.08]">
          <div className="px-5 py-4 flex items-center justify-between">
            <h2 className="font-display font-semibold text-base text-zinc-50">Settings & Backup</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <MaasaiBeadDivider className="w-full h-[2px] opacity-75" />
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-7">
          {/* Security & PWA */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-zinc-400">App & Security</h3>
            <div className="rounded-2xl glass-subtle p-4 space-y-3">
              {userEmail && (
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                  <div className="min-w-0">
                    <p className="text-xs text-zinc-400">Cloud Sync Account</p>
                    <p className="text-sm font-medium text-zinc-100 truncate">{userEmail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="min-h-[38px] px-3 rounded-xl glass-input text-xs text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.08] flex items-center gap-1.5 shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5 text-rose-400" />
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
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl glass-input text-sm font-medium text-zinc-100 hover:bg-white/[0.08] transition-colors"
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
            <div className="rounded-2xl glass-subtle p-4 space-y-3">
              <p className="text-xs text-zinc-400 leading-relaxed">
                Manage custom tags for filtering across all tabs and quick card tagging.
              </p>
              <div className="flex flex-wrap gap-2">
                {customTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 rounded-xl glass-input px-3 py-1.5 text-xs text-zinc-200"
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
                  className="flex-1 h-10 px-3 rounded-xl glass-input text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-3.5 rounded-xl bg-amber-500/15 border border-amber-400/45 hover:bg-amber-500/25 text-xs font-medium text-amber-300 flex items-center gap-1 shrink-0"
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
            <div className="rounded-2xl glass-subtle p-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                {sourceTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 rounded-xl glass-input px-3 py-1.5 text-xs text-zinc-200"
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
                  className="flex-1 h-10 px-3 rounded-xl glass-input text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-3.5 rounded-xl glass-input hover:bg-white/[0.08] text-xs font-medium text-zinc-100 flex items-center gap-1 shrink-0"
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
            <div className="rounded-2xl glass-subtle p-4 space-y-3">
              <p className="text-xs text-zinc-400 leading-relaxed">
                Export all {items.length} tracked {items.length === 1 ? 'item' : 'items'} as a portable JSON file, or restore a backup safely by TMDB ID.
              </p>

              <button
                type="button"
                onClick={handleExport}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl glass-input text-sm font-medium text-zinc-100 hover:bg-white/[0.08] transition-colors"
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
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl glass-input text-sm font-medium text-zinc-100 hover:bg-white/[0.08] disabled:opacity-60 transition-colors"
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
          {/* Danger Zone */}
          {userEmail && (
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-rose-400/90">Danger Zone</h3>
              <div className="rounded-2xl border border-rose-500/25 bg-rose-950/15 p-4 space-y-3">
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Permanently delete your WatchVault account, all{' '}
                  <span className="font-mono tabular-nums text-zinc-200">{items.length}</span>{' '}
                  synced cloud {items.length === 1 ? 'title' : 'titles'}, and all cached data, presets, and PIN access on this device.
                </p>
                <button
                  type="button"
                  onClick={openDeleteModal}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-rose-500/15 border border-rose-400/40 hover:bg-rose-500/25 text-sm font-medium text-rose-200 transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4 text-rose-400" />
                  Delete Account
                </button>
              </div>
            </section>
          )}
        </div>
      </div>

      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
        >
          <div className="w-full max-w-md glass-panel-elevated rounded-3xl border border-white/[0.12] overflow-hidden shadow-2xl">
            <div className="border-b border-white/[0.08]">
              <div className="px-5 py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5 text-rose-400" />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="delete-account-title"
                      className="font-display font-semibold text-base text-zinc-50 truncate"
                    >
                      Delete WatchVault Account
                    </h2>
                    <p className="text-xs text-zinc-400 truncate">{userEmail}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={closeDeleteModal}
                  aria-label="Cancel account deletion"
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] disabled:opacity-40"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <MaasaiBeadDivider className="w-full h-[2px] opacity-75" />
            </div>

            <form onSubmit={handleConfirmDeleteAccount} className="p-5 space-y-4">
              <p className="text-xs text-zinc-300 leading-relaxed">
                This action is permanent and cannot be undone. It will delete all{' '}
                <span className="font-mono tabular-nums font-semibold text-zinc-100">
                  {items.length}
                </span>{' '}
                cloud-synced {items.length === 1 ? 'title' : 'titles'}, remove your Google-linked authentication profile, and wipe cached data, tag presets, and PIN access from this device.
              </p>

              <div className="rounded-2xl glass-subtle p-3.5 space-y-2">
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={() => {
                    handleExport();
                    setBackupDownloaded(true);
                  }}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl glass-input text-xs font-medium text-zinc-100 hover:bg-white/[0.08] disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-emerald-400" />
                  Download Backup First (.json)
                </button>
                {backupDownloaded && (
                  <p className="text-[11px] text-emerald-300 text-center">
                    Backup downloaded to your device.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="delete-confirm-input"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Type <span className="font-mono font-semibold text-rose-300">DELETE</span> to confirm
                </label>
                <input
                  id="delete-confirm-input"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={deletingAccount}
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className="w-full h-11 px-3.5 rounded-xl glass-input font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-rose-400/80"
                />
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Google may ask you to verify your sign-in in a popup before your data is erased.
                </p>
              </div>

              {!isOnline && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-200">
                  Connect to the internet to delete your cloud library and account.
                </div>
              )}

              {deleteError && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-200 leading-relaxed">
                  {deleteError}
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={closeDeleteModal}
                  className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl glass-input text-xs font-medium text-zinc-200 hover:bg-white/[0.08] disabled:opacity-45 flex items-center justify-center transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    !isOnline || deletingAccount || deleteConfirmText.trim() !== 'DELETE'
                  }
                  className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-rose-600/40 disabled:text-zinc-300/60 text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  {deletingAccount ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{deleteStepLabel || 'Deleting account...'}</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      <span>Permanently Delete Account</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
