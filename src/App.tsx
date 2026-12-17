import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteUser,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  ArrowUpDown,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Clock,
  Dices,
  Film,
  ListPlus,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { MediaCard } from './components/MediaCard';
import type { MediaFormDraft } from './components/MediaFormModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SearchHeader } from './components/SearchHeader';
import { KenyanBackdrop, MaasaiBeadDivider } from './components/KenyanMotifs';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { auth, googleProvider } from './lib/firebase';
import {
  cancelPendingOfflineSnapshot,
  clearAllLocalWatchVaultData,
  createMediaItem,
  deleteAllUserMediaItems,
  importBackupMediaItems,
  incrementItemRewatch,
  loadOfflineSnapshot,
  moveItemToBucket,
  removeMediaItem,
  subscribeToMediaItems,
  updateItemCustomTags,
  updateItemMemoryNote,
  updateItemProgress,
  updateMediaItemDetails,
  updateWaitingTmdbInfo,
} from './lib/mediaStore';
import { fetchTmdbMovieDetails, fetchTmdbTvDetails } from './lib/tmdb';
import {
  DEFAULT_CUSTOM_TAGS,
  DEFAULT_SOURCE_TAGS,
  MediaBucket,
  MediaCategory,
  MediaItem,
  TMDBCollectionPart,
  TMDBMovieDetails,
  TMDBSearchResult,
  TMDBTVDetails,
  UpNextSortMode,
} from './types/media';

const EpisodeChecklistModal = lazy(() =>
  import('./components/EpisodeChecklistModal').then((m) => ({ default: m.EpisodeChecklistModal }))
);
const GoogleAuthGate = lazy(() =>
  import('./components/GoogleAuthGate').then((m) => ({ default: m.GoogleAuthGate }))
);
const MediaFormModal = lazy(() =>
  import('./components/MediaFormModal').then((m) => ({ default: m.MediaFormModal }))
);
const PinLockScreen = lazy(() =>
  import('./components/PinLockScreen').then((m) => ({ default: m.PinLockScreen }))
);
const SettingsDrawer = lazy(() =>
  import('./components/SettingsDrawer').then((m) => ({ default: m.SettingsDrawer }))
);
const TitleDetailsModal = lazy(() =>
  import('./components/TitleDetailsModal').then((m) => ({ default: m.TitleDetailsModal }))
);
const TonightsPickModal = lazy(() =>
  import('./components/TonightsPickModal').then((m) => ({ default: m.TonightsPickModal }))
);
const ViewingStatsModal = lazy(() =>
  import('./components/ViewingStatsModal').then((m) => ({ default: m.ViewingStatsModal }))
);

const PIN_STORAGE_KEY = 'watchvault_pin_token';
const SOURCE_TAGS_KEY = 'watchvault_source_tags';
const CUSTOM_TAGS_KEY = 'watchvault_custom_tags';
const UP_NEXT_SORT_KEY = 'watchvault_upnext_sort';
const WAITING_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 24;

const UP_NEXT_SORTS: Array<{ id: UpNextSortMode; label: string }> = [
  { id: 'newest', label: 'Recently Added' },
  { id: 'oldest', label: 'Oldest' },
  { id: 'title_asc', label: 'Title A–Z' },
  { id: 'release_year', label: 'Release Year' },
];

function extractTvUpcomingRelease(details: TMDBTVDetails): {
  nextReleaseDate: string | null;
  nextReleaseLabel: string | null;
} {
  const nextEp = details.nextEpisodeToAir;
  if (!nextEp?.air_date) {
    return { nextReleaseDate: null, nextReleaseLabel: null };
  }
  const sNum = nextEp.season_number;
  const eNum = nextEp.episode_number;
  const epCode =
    typeof sNum === 'number' && typeof eNum === 'number'
      ? `S${String(sNum).padStart(2, '0')} E${String(eNum).padStart(2, '0')}`
      : '';
  const epName = nextEp.name ? String(nextEp.name).trim() : '';
  const label = [epCode, epName].filter(Boolean).join(' · ') || 'Next Episode';
  return {
    nextReleaseDate: String(nextEp.air_date).slice(0, 10),
    nextReleaseLabel: label.slice(0, 200),
  };
}

function extractMovieUpcomingRelease(
  tmdbId: number,
  details: TMDBMovieDetails
): {
  nextReleaseDate: string | null;
  nextReleaseLabel: string | null;
} {
  const parts = details.collectionParts || [];
  const currentIdx = parts.findIndex((p) => p.tmdbId === tmdbId);
  if (currentIdx === -1) {
    return { nextReleaseDate: null, nextReleaseLabel: null };
  }
  const nextPart = parts[currentIdx + 1];
  if (!nextPart) {
    return { nextReleaseDate: null, nextReleaseLabel: null };
  }
  return {
    nextReleaseDate: nextPart.releaseDate ? nextPart.releaseDate.slice(0, 10) : null,
    nextReleaseLabel: nextPart.title ? nextPart.title.slice(0, 200) : null,
  };
}

interface PromptToast {
  id: string;
  message: string;
  actionLabel?: string;
  onAction?: () => Promise<void>;
}

const TABS: Array<{ id: MediaBucket; label: string; icon: typeof Play }> = [
  { id: 'watching', label: 'Watching', icon: Play },
  { id: 'waiting', label: 'Waiting', icon: Clock },
  { id: 'up_next', label: 'Up Next', icon: ListPlus },
  { id: 'watched', label: 'Watched', icon: CheckCircle2 },
];

export default function App() {
  const isOnline = useOnlineStatus();

  // Startup PIN state
  const [pinChecked, setPinChecked] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);

  // Firebase Auth state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  // Library state
  const [items, setItems] = useState<MediaItem[]>(() => loadOfflineSnapshot());
  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  // Navigation & filters
  const [activeTab, setActiveTab] = useState<MediaBucket>('watching');
  const [selectedFilterTags, setSelectedFilterTags] = useState<string[]>([]);
  const [upNextCategory, setUpNextCategory] = useState<'All' | MediaCategory>('All');
  const [upNextSourceTag, setUpNextSourceTag] = useState<string>('All');
  const [upNextSort, setUpNextSort] = useState<UpNextSortMode>(() => {
    try {
      const saved = localStorage.getItem(UP_NEXT_SORT_KEY);
      if (
        saved === 'newest' ||
        saved === 'oldest' ||
        saved === 'title_asc' ||
        saved === 'release_year'
      ) {
        return saved;
      }
    } catch {
      // Fallback to newest
    }
    return 'newest';
  });
  const [watchedQuery, setWatchedQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeTab, selectedFilterTags, upNextCategory, upNextSourceTag, upNextSort, watchedQuery]);

  // Modals, drawers, and feedback
  const [formDraft, setFormDraft] = useState<MediaFormDraft | null>(null);
  const [fetchingDetails, setFetchingDetails] = useState(false);
  const [waitingCheckMode, setWaitingCheckMode] = useState<'idle' | 'manual' | 'auto'>('idle');
  const refreshingWaiting = waitingCheckMode !== 'idle';
  const refreshInFlightRef = useRef(false);
  const checkedWaitingIdsRef = useRef<Set<string>>(new Set());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [detailsItem, setDetailsItem] = useState<MediaItem | null>(null);
  const [checklistItem, setChecklistItem] = useState<MediaItem | null>(null);
  const [tonightsPick, setTonightsPick] = useState<MediaItem | null>(null);
  const [toast, setToast] = useState<PromptToast | null>(null);

  // Source tag presets persisted locally
  const [sourceTags, setSourceTags] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(SOURCE_TAGS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map(String);
        }
      }
    } catch {
      // Fallback to defaults
    }
    return [...DEFAULT_SOURCE_TAGS];
  });

  // Custom tag presets persisted locally + merged with synced Firestore tags
  const [customTagPresets, setCustomTagPresets] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_TAGS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map(String);
        }
      }
    } catch {
      // Fallback to defaults
    }
    return [...DEFAULT_CUSTOM_TAGS];
  });

  const handleUpdateSourceTags = (next: string[]) => {
    setSourceTags(next);
    try {
      localStorage.setItem(SOURCE_TAGS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  };

  const handleUpdateCustomTagPresets = useCallback((next: string[]) => {
    setCustomTagPresets(next);
    try {
      localStorage.setItem(CUSTOM_TAGS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  }, []);

  // Validate persisted PIN token on launch
  useEffect(() => {
    let active = true;
    const checkStoredPin = async () => {
      const storedToken = localStorage.getItem(PIN_STORAGE_KEY);
      if (!storedToken) {
        if (active) {
          setPinUnlocked(false);
          setPinChecked(true);
        }
        return;
      }
      if (!navigator.onLine) {
        if (active) {
          setPinUnlocked(true);
          setPinChecked(true);
        }
        return;
      }
      try {
        const res = await fetch('/api/pin/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: storedToken }),
        });
        if (!active) return;
        if (res.ok) {
          setPinUnlocked(true);
        } else {
          localStorage.removeItem(PIN_STORAGE_KEY);
          setPinUnlocked(false);
        }
      } catch {
        // Offline / server unreachable: keep cached token unlocked for offline browsing
        if (active) setPinUnlocked(true);
      } finally {
        if (active) setPinChecked(true);
      }
    };
    checkStoredPin();
    return () => {
      active = false;
    };
  }, []);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        const cached = loadOfflineSnapshot(nextUser.uid);
        if (cached.length > 0) setItems(cached);
      }
    });
    return unsub;
  }, []);

  const mediaUnsubRef = useRef<(() => void) | null>(null);
  const [listenerNonce, setListenerNonce] = useState(0);

  // Subscribe to Firestore media_items when authenticated
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      mediaUnsubRef.current = null;
      setLoadingLibrary(false);
      return;
    }

    setLoadingLibrary(true);
    setFirestoreError(null);
    const unsub = subscribeToMediaItems(
      user.uid,
      (liveItems) => {
        setItems(liveItems);
        setLoadingLibrary(false);
      },
      (err) => {
        setLoadingLibrary(false);
        setFirestoreError(err.message);
      }
    );
    mediaUnsubRef.current = unsub;

    return () => {
      unsub();
      if (mediaUnsubRef.current === unsub) {
        mediaUnsubRef.current = null;
      }
    };
  }, [authReady, user, listenerNonce]);

  const showToast = useCallback((next: Omit<PromptToast, 'id'>, durationMs = 6000) => {
    const id = String(Date.now());
    setToast({ id, ...next });
    if (durationMs > 0) {
      setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
      }, durationMs);
    }
  }, []);

  const maxWatchedOrder = useMemo(() => {
    let max = 0;
    for (const item of items) {
      if (typeof item.watchedOrder === 'number' && item.watchedOrder > max) {
        max = item.watchedOrder;
      }
    }
    return max;
  }, [items]);

  const maxWatchedOrderRef = useRef(0);
  maxWatchedOrderRef.current = maxWatchedOrder;

  const counts = useMemo(() => {
    const c: Record<MediaBucket, number> = {
      watching: 0,
      waiting: 0,
      up_next: 0,
      watched: 0,
    };
    for (const item of items) {
      c[item.bucket] += 1;
    }
    return c;
  }, [items]);

  const allCustomTags = useMemo(() => {
    const seen = new Set<string>();
    const combined: string[] = [];
    for (const tag of customTagPresets) {
      const key = tag.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(tag);
      }
    }
    for (const item of items) {
      for (const tag of item.customTags || []) {
        const key = tag.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          combined.push(tag);
        }
      }
    }
    return combined;
  }, [customTagPresets, items]);

  const matchesSelectedTags = useCallback(
    (item: MediaItem) => {
      if (selectedFilterTags.length === 0) return true;
      const itemTagKeys = new Set((item.customTags || []).map((t) => t.toLowerCase()));
      return selectedFilterTags.every((t) => itemTagKeys.has(t.toLowerCase()));
    },
    [selectedFilterTags]
  );

  const toggleFilterTag = (tag: string) => {
    setSelectedFilterTags((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === tag.toLowerCase());
      return exists
        ? prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
        : [...prev, tag];
    });
  };

  const watchingItems = useMemo(
    () =>
      items
        .filter((i) => i.bucket === 'watching')
        .filter(matchesSelectedTags)
        .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0)),
    [items, matchesSelectedTags]
  );

  const allWaitingItems = useMemo(
    () => items.filter((i) => i.bucket === 'waiting'),
    [items]
  );

  const waitingItems = useMemo(
    () =>
      allWaitingItems
        .filter(matchesSelectedTags)
        .sort((a, b) => {
          if (Boolean(a.hasNewRelease) !== Boolean(b.hasNewRelease)) {
            return a.hasNewRelease ? -1 : 1;
          }
          const aDate = a.nextReleaseDate || '';
          const bDate = b.nextReleaseDate || '';
          if (aDate && bDate && aDate !== bDate) {
            return aDate.localeCompare(bDate);
          }
          if (Boolean(aDate) !== Boolean(bDate)) {
            return aDate ? -1 : 1;
          }
          return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
        }),
    [allWaitingItems, matchesSelectedTags]
  );

  const handleChangeUpNextSort = (mode: UpNextSortMode) => {
    setUpNextSort(mode);
    try {
      localStorage.setItem(UP_NEXT_SORT_KEY, mode);
    } catch {
      // Ignore storage error
    }
  };

  const upNextItems = useMemo(
    () =>
      items
        .filter((i) => i.bucket === 'up_next')
        .filter((i) => upNextCategory === 'All' || i.category === upNextCategory)
        .filter((i) => upNextSourceTag === 'All' || i.sourceTag === upNextSourceTag)
        .filter(matchesSelectedTags)
        .sort((a, b) => {
          if (upNextSort === 'oldest') {
            return Number(a.updatedAt || 0) - Number(b.updatedAt || 0);
          }
          if (upNextSort === 'title_asc') {
            return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
          }
          if (upNextSort === 'release_year') {
            const ya = /^\d{4}$/.test(a.releaseYear || '') ? Number(a.releaseYear) : 0;
            const yb = /^\d{4}$/.test(b.releaseYear || '') ? Number(b.releaseYear) : 0;
            if (yb !== ya) return yb - ya;
            return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
          }
          return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
        }),
    [items, upNextCategory, upNextSourceTag, matchesSelectedTags, upNextSort]
  );

  const upNextFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (upNextCategory !== 'All') parts.push(upNextCategory);
    if (upNextSourceTag !== 'All') parts.push(upNextSourceTag);
    if (selectedFilterTags.length > 0) parts.push(selectedFilterTags.join(' + '));
    return parts.join(' · ');
  }, [upNextCategory, upNextSourceTag, selectedFilterTags]);

  const drawTonightsPick = useCallback(
    (excludeId?: string) => {
      if (upNextItems.length === 0) return;
      const pool =
        excludeId && upNextItems.length > 1
          ? upNextItems.filter((item) => item.id !== excludeId)
          : upNextItems;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      if (chosen) setTonightsPick(chosen);
    },
    [upNextItems]
  );

  const handleStartWatchingFromPick = async (item: MediaItem) => {
    await moveItemToBucket(item, 'watching', maxWatchedOrder + 1, {
      hasNewRelease: false,
    });
    setTonightsPick(null);
    setActiveTab('watching');
    showToast({ message: `Started watching "${item.title}".` });
  };

  const watchedItems = useMemo(() => {
    const q = watchedQuery.trim().toLowerCase();
    return items
      .filter((i) => i.bucket === 'watched')
      .filter(matchesSelectedTags)
      .filter((i) => !q || i.title.toLowerCase().includes(q) || i.memoryNote.toLowerCase().includes(q))
      .sort((a, b) => (b.watchedOrder ?? 0) - (a.watchedOrder ?? 0));
  }, [items, watchedQuery, matchesSelectedTags]);

  const handleLockApp = () => {
    localStorage.removeItem(PIN_STORAGE_KEY);
    setPinUnlocked(false);
  };

  const handleSignOut = async () => {
    setSettingsOpen(false);
    await signOut(auth);
  };

  const handleDeleteAccount = async (onStep?: (stepLabel: string) => void) => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('No signed-in account found.');
    }
    if (!navigator.onLine || !isOnline) {
      throw new Error('Connect to the internet to delete your cloud library and account.');
    }

    const runReauth = async () => {
      onStep?.('Verifying Google session...');
      try {
        await reauthenticateWithPopup(currentUser, googleProvider);
      } catch (err: any) {
        const code = String(err?.code || '');
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          throw new Error(
            'Google verification was canceled. Your account and library were not deleted.'
          );
        }
        if (code === 'auth/user-mismatch') {
          throw new Error(
            `Please verify with the same Google account (${
              currentUser.email || 'currently signed in'
            }).`
          );
        }
        throw new Error(err?.message || 'Google re-authentication failed.');
      }
    };

    const lastSignInMs = currentUser.metadata?.lastSignInTime
      ? Date.parse(currentUser.metadata.lastSignInTime)
      : 0;
    const needsFreshReauth =
      !lastSignInMs || Number.isNaN(lastSignInMs) || Date.now() - lastSignInMs > 2 * 60 * 1000;

    if (needsFreshReauth) {
      await runReauth();
    }

    mediaUnsubRef.current?.();
    mediaUnsubRef.current = null;
    cancelPendingOfflineSnapshot();

    try {
      onStep?.('Deleting cloud library...');
      await deleteAllUserMediaItems(currentUser.uid);

      onStep?.('Removing account...');
      try {
        await deleteUser(currentUser);
      } catch (err: any) {
        if (err?.code === 'auth/requires-recent-login') {
          await runReauth();
          await deleteUser(currentUser);
        } else {
          throw err;
        }
      }
    } catch (err) {
      if (auth.currentUser) {
        setListenerNonce((n) => n + 1);
      }
      throw err;
    }

    clearAllLocalWatchVaultData(currentUser.uid);
    setItems([]);
    setSourceTags([...DEFAULT_SOURCE_TAGS]);
    setCustomTagPresets([...DEFAULT_CUSTOM_TAGS]);
    setUpNextSort('newest');
    setSelectedFilterTags([]);
    setUpNextCategory('All');
    setUpNextSourceTag('All');
    setWatchedQuery('');
    setFormDraft(null);
    setDetailsItem(null);
    setChecklistItem(null);
    setTonightsPick(null);
    setStatsOpen(false);
    setSettingsOpen(false);
    setToast(null);
    setPinUnlocked(false);
  };

  // Search selection -> open Add or Edit Modal
  const handleSelectSearchResult = async (
    result: TMDBSearchResult,
    existingItem?: MediaItem
  ) => {
    if (existingItem) {
      setFormDraft({
        mode: 'edit',
        existingItem,
        tmdbId: existingItem.tmdbId,
        mediaType: existingItem.mediaType,
        category: existingItem.category,
        title: existingItem.title,
        posterPath: existingItem.posterPath,
        releaseYear: existingItem.releaseYear,
        bucket: existingItem.bucket,
        currentSeason: existingItem.currentSeason,
        currentEpisode: existingItem.currentEpisode,
        seasonsMap: existingItem.seasonsMap,
        seriesStatus: existingItem.seriesStatus,
        collectionId: existingItem.collectionId,
        collectionName: existingItem.collectionName,
        sequelInfo: existingItem.sequelInfo,
        memoryNote: existingItem.memoryNote,
        sourceTag: existingItem.sourceTag,
        customTags: existingItem.customTags || [],
        rewatchCount: existingItem.rewatchCount ?? 0,
      });
      showToast({
        message: `"${existingItem.title}" is already in ${existingItem.bucket.replace('_', ' ')}.`,
      });
      return;
    }

    setFetchingDetails(true);
    try {
      if (result.mediaType === 'tv') {
        const details = await fetchTmdbTvDetails(result.tmdbId);
        const upcoming = extractTvUpcomingRelease(details);
        setFormDraft({
          mode: 'create',
          tmdbId: details.tmdbId,
          mediaType: 'tv',
          category: result.category === 'Animation' ? 'Animation' : details.category,
          title: details.title || result.title,
          posterPath: details.posterPath || result.posterPath,
          releaseYear: details.releaseYear || result.releaseYear,
          bucket: 'watching',
          currentSeason: 1,
          currentEpisode: 0,
          seasonsMap: details.seasonsMap,
          seriesStatus: details.seriesStatus,
          collectionId: null,
          collectionName: null,
          sequelInfo: null,
          memoryNote: '',
          sourceTag: '',
          customTags: [],
          nextReleaseDate: upcoming.nextReleaseDate,
          nextReleaseLabel: upcoming.nextReleaseLabel,
        });
      } else {
        const details = await fetchTmdbMovieDetails(result.tmdbId);
        const upcoming = extractMovieUpcomingRelease(details.tmdbId, details);
        setFormDraft({
          mode: 'create',
          tmdbId: details.tmdbId,
          mediaType: 'movie',
          category: result.category === 'Animation' ? 'Animation' : details.category,
          title: details.title || result.title,
          posterPath: details.posterPath || result.posterPath,
          releaseYear: details.releaseYear || result.releaseYear,
          bucket: 'up_next',
          currentSeason: 1,
          currentEpisode: 0,
          seasonsMap: [],
          seriesStatus: details.seriesStatus,
          collectionId: details.collectionId,
          collectionName: details.collectionName,
          sequelInfo: details.sequelInfo,
          memoryNote: '',
          sourceTag: '',
          customTags: [],
          nextReleaseDate: upcoming.nextReleaseDate,
          nextReleaseLabel: upcoming.nextReleaseLabel,
        });
      }
    } catch (err: any) {
      showToast({
        message: err?.message || 'Could not load TMDB details.',
      });
    } finally {
      setFetchingDetails(false);
    }
  };

  const handleOpenEditModal = useCallback((item: MediaItem) => {
    setFormDraft({
      mode: 'edit',
      existingItem: item,
      tmdbId: item.tmdbId,
      mediaType: item.mediaType,
      category: item.category,
      title: item.title,
      posterPath: item.posterPath,
      releaseYear: item.releaseYear,
      bucket: item.bucket,
      currentSeason: item.currentSeason,
      currentEpisode: item.currentEpisode,
      seasonsMap: item.seasonsMap,
      seriesStatus: item.seriesStatus,
      collectionId: item.collectionId,
      collectionName: item.collectionName,
      sequelInfo: item.sequelInfo,
      memoryNote: item.memoryNote,
      sourceTag: item.sourceTag,
      customTags: item.customTags || [],
      rewatchCount: item.rewatchCount ?? 0,
    });
  }, []);

  const handleOpenDetails = useCallback((selected: MediaItem) => {
    setDetailsItem(selected);
  }, []);

  const handleOpenEpisodes = useCallback((selected: MediaItem) => {
    setChecklistItem(selected);
  }, []);

  const registerNewCustomTags = useCallback(
    (tags: string[]) => {
      const additions = tags.filter(
        (t) => !customTagPresets.some((p) => p.toLowerCase() === t.toLowerCase())
      );
      if (additions.length > 0) {
        handleUpdateCustomTagPresets([...customTagPresets, ...additions]);
      }
    },
    [customTagPresets, handleUpdateCustomTagPresets]
  );

  const handleSubmitForm = async (values: {
    category: MediaCategory;
    bucket: MediaBucket;
    currentSeason: number;
    currentEpisode: number;
    memoryNote: string;
    sourceTag: string;
    customTags: string[];
    rewatchCount?: number;
  }) => {
    if (!user || !formDraft) return;
    registerNewCustomTags(values.customTags);
    if (formDraft.mode === 'create') {
      await createMediaItem(user.uid, {
        tmdbId: formDraft.tmdbId,
        mediaType: formDraft.mediaType,
        category: values.category,
        title: formDraft.title,
        posterPath: formDraft.posterPath,
        releaseYear: formDraft.releaseYear,
        bucket: values.bucket,
        currentSeason: values.currentSeason,
        currentEpisode: values.currentEpisode,
        seasonsMap: formDraft.seasonsMap,
        seriesStatus: formDraft.seriesStatus,
        collectionId: formDraft.collectionId,
        collectionName: formDraft.collectionName,
        sequelInfo: formDraft.sequelInfo,
        memoryNote: values.memoryNote,
        sourceTag: values.sourceTag,
        watchedOrder: values.bucket === 'watched' ? maxWatchedOrder + 1 : null,
        customTags: values.customTags,
        nextReleaseDate: formDraft.nextReleaseDate ?? null,
        nextReleaseLabel: formDraft.nextReleaseLabel ?? null,
      });
      setActiveTab(values.bucket);
    } else if (formDraft.existingItem) {
      await updateMediaItemDetails(
        formDraft.existingItem,
        values,
        maxWatchedOrder + 1
      );
    }
  };

  const handleDeleteItem = async (item: MediaItem) => {
    await removeMediaItem(item.id);
    showToast({ message: `Removed "${item.title}" from WatchVault.` });
  };

  // +1 Ep handler with automatic season rollover & end-of-season prompt
  const handleIncrementEpisode = useCallback(
    async (item: MediaItem) => {
      const sortedSeasons = [...(item.seasonsMap || [])].sort(
        (a, b) => a.seasonNumber - b.seasonNumber
      );
      const currSeasonEntry = sortedSeasons.find(
        (s) => s.seasonNumber === item.currentSeason
      );
      const nextEp = item.currentEpisode + 1;

      if (currSeasonEntry && currSeasonEntry.episodeCount > 0 && nextEp > currSeasonEntry.episodeCount) {
        const nextSeasonEntry = sortedSeasons.find(
          (s) => s.seasonNumber > item.currentSeason && s.episodeCount > 0
        );
        if (nextSeasonEntry) {
          await updateItemProgress(item.id, nextSeasonEntry.seasonNumber, 1);
          showToast({
            message: `Rolled over to ${item.title} S${String(
              nextSeasonEntry.seasonNumber
            ).padStart(2, '0')} E01`,
          });
          return;
        }

        // Final episode of latest available season reached!
        await updateItemProgress(item.id, item.currentSeason, currSeasonEntry.episodeCount);
        const isReturning =
          item.seriesStatus === 'Returning Series' || item.seriesStatus === 'In Production';

        if (isReturning) {
          showToast(
            {
              message: 'Caught up! Move to Waiting for Next Season?',
              actionLabel: 'Move to Waiting',
              onAction: async () => {
                await moveItemToBucket(item, 'waiting', maxWatchedOrderRef.current + 1, {
                  currentSeason: item.currentSeason,
                  currentEpisode: currSeasonEntry.episodeCount,
                  hasNewRelease: false,
                });
                setToast(null);
              },
            },
            10000
          );
        } else {
          showToast(
            {
              message: 'Series finished! Move to Watched?',
              actionLabel: 'Move to Watched',
              onAction: async () => {
                await moveItemToBucket(item, 'watched', maxWatchedOrderRef.current + 1, {
                  currentSeason: item.currentSeason,
                  currentEpisode: currSeasonEntry.episodeCount,
                });
                setToast(null);
              },
            },
            10000
          );
        }
        return;
      }

      // Normal increment within current season
      await updateItemProgress(item.id, item.currentSeason, nextEp);

      // Also check if this increment just hit the exact final episode of the entire available series
      if (currSeasonEntry && currSeasonEntry.episodeCount > 0 && nextEp === currSeasonEntry.episodeCount) {
        const hasLaterSeason = sortedSeasons.some(
          (s) => s.seasonNumber > item.currentSeason && s.episodeCount > 0
        );
        if (!hasLaterSeason) {
          const isReturning =
            item.seriesStatus === 'Returning Series' || item.seriesStatus === 'In Production';
          if (isReturning) {
            showToast(
              {
                message: 'Caught up! Move to Waiting for Next Season?',
                actionLabel: 'Move to Waiting',
                onAction: async () => {
                  await moveItemToBucket(item, 'waiting', maxWatchedOrderRef.current + 1, {
                    currentSeason: item.currentSeason,
                    currentEpisode: nextEp,
                    hasNewRelease: false,
                  });
                  setToast(null);
                },
              },
              10000
            );
          } else {
            showToast(
              {
                message: 'Series finished! Move to Watched?',
                actionLabel: 'Move to Watched',
                onAction: async () => {
                  await moveItemToBucket(item, 'watched', maxWatchedOrderRef.current + 1, {
                    currentSeason: item.currentSeason,
                    currentEpisode: nextEp,
                  });
                  setToast(null);
                },
              },
              10000
            );
          }
        }
      }
    },
    [showToast]
  );

  const handleUpdateMovieProgress = useCallback(async (item: MediaItem, percent: number) => {
    await updateItemProgress(item.id, item.currentSeason, percent);
  }, []);

  const handleSelectEpisode = async (
    item: MediaItem,
    seasonNumber: number,
    episodeNumber: number
  ) => {
    await updateItemProgress(item.id, seasonNumber, episodeNumber);

    const sortedSeasons = [...(item.seasonsMap || [])].sort(
      (a, b) => a.seasonNumber - b.seasonNumber
    );
    const selectedSeasonEntry = sortedSeasons.find((s) => s.seasonNumber === seasonNumber);
    const hasLaterSeason = sortedSeasons.some(
      (s) => s.seasonNumber > seasonNumber && s.episodeCount > 0
    );

    if (
      item.bucket === 'watching' &&
      !hasLaterSeason &&
      selectedSeasonEntry &&
      selectedSeasonEntry.episodeCount > 0 &&
      episodeNumber >= selectedSeasonEntry.episodeCount
    ) {
      const isReturning =
        item.seriesStatus === 'Returning Series' || item.seriesStatus === 'In Production';
      if (isReturning) {
        showToast(
          {
            message: 'Caught up! Move to Waiting for Next Season?',
            actionLabel: 'Move to Waiting',
            onAction: async () => {
              await moveItemToBucket(item, 'waiting', maxWatchedOrderRef.current + 1, {
                currentSeason: seasonNumber,
                currentEpisode: episodeNumber,
                hasNewRelease: false,
              });
              setChecklistItem(null);
              setToast(null);
            },
          },
          10000
        );
      } else {
        showToast(
          {
            message: 'Series finished! Move to Watched?',
            actionLabel: 'Move to Watched',
            onAction: async () => {
              await moveItemToBucket(item, 'watched', maxWatchedOrderRef.current + 1, {
                currentSeason: seasonNumber,
                currentEpisode: episodeNumber,
              });
              setChecklistItem(null);
              setToast(null);
            },
          },
          10000
        );
      }
    }
  };

  const handleIncrementRewatch = useCallback(
    async (item: MediaItem) => {
      await incrementItemRewatch(item.id);
      const nextCount = (item.rewatchCount ?? 0) + 1;
      showToast({
        message: `Logged rewatch #${nextCount} for "${item.title}".`,
      });
    },
    [showToast]
  );

  const handleMoveBucket = useCallback(
    async (item: MediaItem, targetBucket: MediaBucket) => {
      const nextOrder = maxWatchedOrderRef.current + 1;
      await moveItemToBucket(item, targetBucket, nextOrder, {
        hasNewRelease: false,
      });
      if (targetBucket === 'watched') {
        showToast({ message: `Marked "${item.title}" as Watched (#${nextOrder}).` });
      }
    },
    [showToast]
  );

  const handleSaveNote = useCallback(async (item: MediaItem, note: string) => {
    await updateItemMemoryNote(item.id, note);
  }, []);

  const handleUpdateCardCustomTags = useCallback(
    async (item: MediaItem, tags: string[]) => {
      registerNewCustomTags(tags);
      await updateItemCustomTags(item.id, tags);
    },
    [registerNewCustomTags]
  );

  const handleQuickAddSequel = async (part: TMDBCollectionPart) => {
    if (!user) return;
    const alreadyExists = items.some(
      (i) => i.mediaType === 'movie' && i.tmdbId === part.tmdbId
    );
    if (alreadyExists) {
      showToast({ message: `"${part.title}" is already in your WatchVault.` });
      return;
    }

    try {
      const details = await fetchTmdbMovieDetails(part.tmdbId);
      const targetBucket: MediaBucket = part.isReleased ? 'up_next' : 'waiting';
      const upcoming = extractMovieUpcomingRelease(details.tmdbId, details);

      await createMediaItem(user.uid, {
        tmdbId: details.tmdbId,
        mediaType: 'movie',
        category: details.category,
        title: details.title || part.title,
        posterPath: details.posterPath || part.posterPath,
        releaseYear:
          details.releaseYear || (part.releaseDate ? part.releaseDate.slice(0, 4) : ''),
        bucket: targetBucket,
        currentSeason: 1,
        currentEpisode: 0,
        seasonsMap: [],
        seriesStatus: details.seriesStatus,
        collectionId: details.collectionId,
        collectionName: details.collectionName,
        sequelInfo: details.sequelInfo,
        memoryNote: '',
        sourceTag: '',
        watchedOrder: null,
        customTags: [],
        nextReleaseDate:
          targetBucket === 'waiting'
            ? part.releaseDate
              ? part.releaseDate.slice(0, 10)
              : upcoming.nextReleaseDate
            : upcoming.nextReleaseDate,
        nextReleaseLabel:
          targetBucket === 'waiting'
            ? (details.title || part.title).slice(0, 200)
            : upcoming.nextReleaseLabel,
      });

      showToast({
        message: `Added "${details.title || part.title}" to ${
          targetBucket === 'waiting' ? 'Waiting' : 'Up Next'
        }.`,
      });
    } catch (err: any) {
      showToast({
        message: err?.message || `Could not add "${part.title}".`,
      });
    }
  };

  // Shared TMDB refresh for Waiting items (manual or silent 24h background)
  const refreshWaitingItems = useCallback(
    async (targetItems: MediaItem[], options: { silent: boolean }) => {
      if (refreshInFlightRef.current || targetItems.length === 0) return;
      if (!isOnline) {
        if (!options.silent) {
          showToast({ message: 'Connect to the internet to check TMDB for updates.' });
        }
        return;
      }

      refreshInFlightRef.current = true;
      setWaitingCheckMode(options.silent ? 'auto' : 'manual');
      let newReleasesCount = 0;

      try {
        for (const item of targetItems) {
          checkedWaitingIdsRef.current.add(item.id);
          try {
            if (item.mediaType === 'tv') {
              const details = await fetchTmdbTvDetails(item.tmdbId);
              const upcoming = extractTvUpcomingRelease(details);
              const oldMaxSeason = Math.max(
                0,
                ...(item.seasonsMap || []).map((s) => s.seasonNumber)
              );
              const newMaxSeason = Math.max(
                0,
                ...(details.seasonsMap || []).map((s) => s.seasonNumber)
              );
              const oldTotalEps = (item.seasonsMap || []).reduce(
                (acc, s) => acc + s.episodeCount,
                0
              );
              const newTotalEps = (details.seasonsMap || []).reduce(
                (acc, s) => acc + s.episodeCount,
                0
              );
              const hasMoreContent =
                newMaxSeason > oldMaxSeason || newTotalEps > oldTotalEps;
              const flagged = Boolean(item.hasNewRelease || hasMoreContent);

              if (hasMoreContent) newReleasesCount += 1;

              await updateWaitingTmdbInfo(item.id, {
                seasonsMap: details.seasonsMap,
                seriesStatus: details.seriesStatus,
                collectionId: null,
                collectionName: null,
                sequelInfo: null,
                hasNewRelease: flagged,
                nextReleaseDate: upcoming.nextReleaseDate,
                nextReleaseLabel: upcoming.nextReleaseLabel,
              });
            } else {
              const details = await fetchTmdbMovieDetails(item.tmdbId);
              const upcoming = extractMovieUpcomingRelease(item.tmdbId, details);
              const sequelChanged =
                Boolean(details.sequelInfo && details.sequelInfo !== item.sequelInfo) ||
                details.hasReleasedSequel;
              const flagged = Boolean(item.hasNewRelease || sequelChanged);

              if (sequelChanged) newReleasesCount += 1;

              await updateWaitingTmdbInfo(item.id, {
                seasonsMap: [],
                seriesStatus: details.seriesStatus,
                collectionId: details.collectionId,
                collectionName: details.collectionName,
                sequelInfo: details.sequelInfo,
                hasNewRelease: flagged,
                nextReleaseDate: upcoming.nextReleaseDate,
                nextReleaseLabel: upcoming.nextReleaseLabel,
              });
            }
          } catch {
            // Continue refreshing remaining items if one fails
          }
        }

        if (options.silent) {
          if (newReleasesCount > 0) {
            showToast({
              message: `Waiting update: ${newReleasesCount} new release${
                newReleasesCount > 1 ? 's' : ''
              } detected on TMDB!`,
            });
          }
        } else {
          showToast({
            message:
              newReleasesCount > 0
                ? `Refreshed ${targetItems.length} titles · ${newReleasesCount} new release${
                    newReleasesCount > 1 ? 's' : ''
                  } detected!`
                : `Checked ${targetItems.length} titles · Everything is up to date.`,
          });
        }
      } finally {
        refreshInFlightRef.current = false;
        setWaitingCheckMode('idle');
      }
    },
    [isOnline, showToast]
  );

  // Manual Refresh Updates in Waiting Tab
  const handleRefreshWaitingUpdates = () => {
    void refreshWaitingItems(allWaitingItems, { silent: false });
  };

  // Automatic 24-hour background TMDB check for Waiting items when online
  useEffect(() => {
    if (!pinUnlocked || !authReady || !user || !isOnline || loadingLibrary) return;
    if (refreshInFlightRef.current) return;

    const now = Date.now();
    const staleItems = allWaitingItems.filter(
      (item) =>
        !checkedWaitingIdsRef.current.has(item.id) &&
        (!item.lastCheckedAt || now - item.lastCheckedAt >= WAITING_CHECK_INTERVAL_MS)
    );

    if (staleItems.length === 0) return;

    for (const item of staleItems) {
      checkedWaitingIdsRef.current.add(item.id);
    }

    void refreshWaitingItems(staleItems, { silent: true });
  }, [pinUnlocked, authReady, user, isOnline, loadingLibrary, allWaitingItems, refreshWaitingItems]);

  // Gate 1: Checking PIN state
  if (!pinChecked) {
    return (
      <div className="relative min-h-screen bg-[#070709] flex items-center justify-center">
        <KenyanBackdrop />
        <Loader2 className="relative z-10 w-6 h-6 text-amber-400 animate-spin" />
      </div>
    );
  }

  const gateFallback = (
    <div className="relative min-h-screen bg-[#070709] flex items-center justify-center">
      <KenyanBackdrop />
      <Loader2 className="relative z-10 w-6 h-6 text-amber-400 animate-spin" />
    </div>
  );

  // Gate 2: PIN Lock Screen
  if (!pinUnlocked) {
    return (
      <Suspense fallback={gateFallback}>
        <PinLockScreen onUnlock={() => setPinUnlocked(true)} />
      </Suspense>
    );
  }

  // Gate 3: Firebase Auth readiness
  if (!authReady) {
    return gateFallback;
  }

  // Allow offline browsing of cached Watched / library if signed-in user isn't online
  const canBrowseOfflineCache = !user && !isOnline && items.length > 0;
  if (!user && !canBrowseOfflineCache) {
    return (
      <Suspense fallback={gateFallback}>
        <GoogleAuthGate onLockApp={handleLockApp} />
      </Suspense>
    );
  }

  const currentList =
    activeTab === 'watching'
      ? watchingItems
      : activeTab === 'waiting'
      ? waitingItems
      : activeTab === 'up_next'
      ? upNextItems
      : watchedItems;
  const visibleList = currentList.slice(0, visibleCount);
  const remainingCount = Math.max(0, currentList.length - visibleList.length);

  return (
    <div className="relative min-h-screen bg-[#070709] text-zinc-100 pb-24 md:pb-10">
      <KenyanBackdrop />
      <div className="relative z-10">
      <SearchHeader
        items={items}
        onSelectSearchResult={handleSelectSearchResult}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {fetchingDetails && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center">
          <div className="rounded-2xl glass-panel-elevated px-5 py-4 flex items-center gap-3 text-sm text-zinc-200">
            <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
            <span>Fetching TMDB details...</span>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 md:pt-7 md:grid md:grid-cols-[224px_1fr] md:gap-8">
        {/* Desktop Sidebar Navigation */}
        <aside className="hidden md:flex flex-col gap-5 sticky top-20 self-start">
          <nav className="glass-panel rounded-2xl p-2 space-y-1" aria-label="WatchVault buckets">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-sm font-medium transition-all duration-150 ${
                    active
                      ? 'bg-white/[0.1] text-zinc-50 border border-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap">
                    <Icon
                      className={`w-4 h-4 ${
                        active
                          ? tab.id === 'watched'
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                          : 'text-zinc-500'
                      }`}
                    />
                    {tab.label}
                  </span>
                  <span
                    className={`font-mono text-xs ${
                      active
                        ? tab.id === 'watched'
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                        : 'text-zinc-500'
                    }`}
                  >
                    {counts[tab.id]}
                  </span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setStatsOpen(true)}
            className="w-full min-h-[44px] px-3.5 rounded-2xl glass-panel flex items-center justify-between text-sm font-medium text-zinc-200 hover:text-amber-300 hover:border-amber-400/35 transition-colors"
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <BarChart3 className="w-4 h-4 text-amber-400" />
              Insights
            </span>
            <span className="font-mono text-xs text-zinc-400">{items.length}</span>
          </button>

          <div className="pt-1 space-y-3">
            <PWAInstallButton variant="full" />
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="min-w-0">
          <div key={activeTab} className="space-y-5 animate-bucket-enter">
          {/* Tab Header & Contextual Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display font-bold text-xl sm:text-2xl tracking-tight text-zinc-50">
                {TABS.find((t) => t.id === activeTab)?.label}
              </h1>
              <p className="text-xs text-zinc-400 mt-0.5">
                {activeTab === 'watching' &&
                  'Active shows, animations, and half-watched movies.'}
                {activeTab === 'waiting' &&
                  'Caught-up returning series and franchise movies awaiting sequels.'}
                {activeTab === 'up_next' &&
                  'Queued watchlist organized by category and source.'}
                {activeTab === 'watched' &&
                  'Chronological completion log across all devices.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setStatsOpen(true)}
                className="md:hidden min-h-[40px] px-3 rounded-xl glass-input text-xs font-medium text-zinc-200 hover:text-amber-300 flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <BarChart3 className="w-3.5 h-3.5 text-amber-400" />
                Insights
              </button>

              {activeTab === 'waiting' && (
                <div className="flex items-center gap-3">
                  {waitingCheckMode === 'auto' && (
                    <span className="text-xs text-zinc-400">Auto-checking dates...</span>
                  )}
                  <button
                    type="button"
                    disabled={refreshingWaiting || allWaitingItems.length === 0}
                    onClick={handleRefreshWaitingUpdates}
                    className="min-h-[42px] px-4 rounded-xl glass-input !border-amber-400/40 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50 flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${refreshingWaiting ? 'animate-spin' : ''}`}
                    />
                    {refreshingWaiting ? 'Checking TMDB...' : 'Refresh Updates'}
                  </button>
                </div>
              )}

              {activeTab === 'up_next' && (
                <button
                  type="button"
                  disabled={upNextItems.length === 0}
                  onClick={() => drawTonightsPick()}
                  className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-xs font-semibold text-zinc-950 hover:brightness-105 disabled:opacity-45 flex items-center gap-2 shadow-sm shadow-amber-500/20 transition-all whitespace-nowrap"
                >
                  <Dices className="w-3.5 h-3.5" />
                  Tonight's Pick
                </button>
              )}
            </div>
          </div>

          {/* All-Tabs Custom Tag Filter Bar */}
          {allCustomTags.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1" aria-label="Filter by custom tag">
              <span className="text-amber-400/80 pr-1 shrink-0 flex items-center">
                <Tag className="w-3.5 h-3.5" />
              </span>
              <button
                type="button"
                onClick={() => setSelectedFilterTags([])}
                className={`min-h-[34px] px-3 rounded-lg text-xs border transition-colors whitespace-nowrap shrink-0 ${
                  selectedFilterTags.length === 0
                    ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-semibold'
                    : 'glass-subtle text-zinc-400 hover:text-zinc-200'
                }`}
              >
                All Tags
              </button>
              {allCustomTags.map((tag) => {
                const active = selectedFilterTags.some(
                  (t) => t.toLowerCase() === tag.toLowerCase()
                );
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleFilterTag(tag)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs border transition-colors whitespace-nowrap shrink-0 ${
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
          )}

          {/* Up Next Category & Source Tag Filters */}
          {activeTab === 'up_next' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['All', 'Movie', 'TV Show', 'Animation'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setUpNextCategory(cat)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                      upNextCategory === cat
                        ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                        : 'glass-subtle text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setUpNextSourceTag('All')}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs border transition-colors whitespace-nowrap ${
                    upNextSourceTag === 'All'
                      ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-medium'
                      : 'glass-subtle text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  All Sources
                </button>
                {sourceTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setUpNextSourceTag(tag)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs border transition-colors whitespace-nowrap ${
                      upNextSourceTag === tag
                        ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-medium'
                      : 'glass-subtle text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>

              <div
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
                aria-label="Sort Up Next queue"
              >
                <span className="text-zinc-400 pr-1 shrink-0 flex items-center gap-1 text-xs">
                  <ArrowUpDown className="w-3.5 h-3.5 text-amber-400/85" />
                  Sort:
                </span>
                {UP_NEXT_SORTS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChangeUpNextSort(opt.id)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs border transition-colors whitespace-nowrap shrink-0 ${
                      upNextSort === opt.id
                        ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-semibold'
                        : 'glass-subtle text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Watched Instant Local Search */}
          {activeTab === 'watched' && (
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={watchedQuery}
                onChange={(e) => setWatchedQuery(e.target.value)}
                placeholder="Verify watched title or note (works offline)..."
                className="w-full h-10 pl-10 pr-4 rounded-xl glass-input text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400/70"
              />
            </div>
          )}

          {firestoreError && (
            <div className="rounded-2xl bg-rose-500/15 border border-rose-500/35 p-4 text-xs text-rose-200 backdrop-blur-md">
              Sync error: {firestoreError}
            </div>
          )}

          {loadingLibrary && items.length === 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-44 rounded-2xl glass-panel animate-pulse"
                />
              ))}
            </div>
          ) : currentList.length === 0 ? (
            <div className="rounded-2xl glass-panel p-10 text-center space-y-2.5">
              <div className="mx-auto w-11 h-11 rounded-2xl glass-subtle flex items-center justify-center">
                {activeTab === 'waiting' ? (
                  <Sparkles className="w-5 h-5 text-amber-400/80" />
                ) : (
                  <Film className="w-5 h-5 text-amber-400/80" />
                )}
              </div>
              <h2 className="font-display font-semibold text-base text-zinc-100">
                {activeTab === 'watching' && 'Nothing active right now'}
                {activeTab === 'waiting' && 'No shows or sequels waiting'}
                {activeTab === 'up_next' && 'Your Up Next queue is clear'}
                {activeTab === 'watched' &&
                  (watchedQuery ? 'No matching watched titles' : 'No watched history yet')}
              </h2>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
                {selectedFilterTags.length > 0
                  ? `No titles in this tab match ${selectedFilterTags.join(' + ')}.`
                  : activeTab === 'watched' && watchedQuery
                  ? `No watched items matched "${watchedQuery}".`
                  : 'Use the TMDB search bar above to add a Movie, TV Show, or Animation to WatchVault.'}
              </p>
              {selectedFilterTags.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedFilterTags([])}
                  className="mt-2 min-h-[36px] px-3.5 rounded-xl glass-input text-xs font-medium text-zinc-200 hover:bg-white/[0.09]"
                >
                  Clear Tag Filter
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {visibleList.map((item) => (
                  <MediaCard
                    key={item.id}
                    item={item}
                    availableCustomTags={allCustomTags}
                    onIncrementEpisode={handleIncrementEpisode}
                    onUpdateMovieProgress={handleUpdateMovieProgress}
                    onMoveBucket={handleMoveBucket}
                    onSaveNote={handleSaveNote}
                    onUpdateCustomTags={handleUpdateCardCustomTags}
                    onEdit={handleOpenEditModal}
                    onOpenDetails={handleOpenDetails}
                    onOpenEpisodes={handleOpenEpisodes}
                    onIncrementRewatch={handleIncrementRewatch}
                  />
                ))}
              </div>
              {remainingCount > 0 && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="min-h-[44px] px-5 rounded-xl glass-subtle text-xs font-semibold text-zinc-200 hover:text-amber-300 hover:border-amber-400/40 flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <ChevronDown className="w-4 h-4 text-amber-400" />
                    <span>Load More</span>
                    <span className="font-mono tabular-nums text-zinc-400">
                      · {remainingCount} remaining
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 glass-bar border-t border-white/[0.09] pb-safe"
      >
        <MaasaiBeadDivider className="w-full h-[2px] opacity-75" />
        <div className="grid grid-cols-4 h-[60px] items-center">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? tab.id === 'watched'
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                  {tab.label} ({counts[tab.id]})
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Action / Status Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-50 rounded-2xl glass-panel-elevated p-3.5 flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-zinc-100 leading-snug">{toast.message}</p>
          <div className="flex items-center gap-2 shrink-0">
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={toast.onAction}
                className="min-h-[36px] px-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-xs font-semibold text-zinc-950 hover:brightness-105 whitespace-nowrap"
              >
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-zinc-400 hover:text-zinc-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <OfflineIndicator />

      <Suspense fallback={null}>
        {formDraft && (
          <MediaFormModal
            draft={formDraft}
            sourceTags={sourceTags}
            availableCustomTags={allCustomTags}
            onClose={() => setFormDraft(null)}
            onSubmit={handleSubmitForm}
            onDelete={handleDeleteItem}
          />
        )}

        {settingsOpen && (
          <SettingsDrawer
            open={settingsOpen}
            isOnline={isOnline}
            userEmail={user?.email ?? null}
            items={items}
            sourceTags={sourceTags}
            customTags={customTagPresets}
            onClose={() => setSettingsOpen(false)}
            onUpdateSourceTags={handleUpdateSourceTags}
            onUpdateCustomTags={handleUpdateCustomTagPresets}
            onImportBackup={async (rawItems) => {
              if (!user) return { imported: 0, skipped: rawItems.length };
              return importBackupMediaItems(user.uid, rawItems, items);
            }}
            onLockApp={handleLockApp}
            onSignOut={handleSignOut}
            onDeleteAccount={handleDeleteAccount}
          />
        )}

        {statsOpen && (
          <ViewingStatsModal
            open={statsOpen}
            items={items}
            onClose={() => setStatsOpen(false)}
            onSelectTagFilter={(tag) => setSelectedFilterTags([tag])}
            onSelectSourceFilter={(source) => {
              setActiveTab('up_next');
              setUpNextSourceTag(source);
            }}
          />
        )}

        {detailsItem && (
          <TitleDetailsModal
            item={items.find((i) => i.id === detailsItem.id) ?? detailsItem}
            existingItems={items}
            isOnline={isOnline}
            onClose={() => setDetailsItem(null)}
            onQuickAddSequel={handleQuickAddSequel}
            onSelectEpisode={handleSelectEpisode}
          />
        )}

        {checklistItem && (
          <EpisodeChecklistModal
            item={items.find((i) => i.id === checklistItem.id) ?? checklistItem}
            isOnline={isOnline}
            onClose={() => setChecklistItem(null)}
            onSelectEpisode={handleSelectEpisode}
          />
        )}

        {tonightsPick && (
          <TonightsPickModal
            pick={
              items.find((i) => i.id === tonightsPick.id && i.bucket === 'up_next') ?? null
            }
            candidateCount={upNextItems.length}
            filterSummary={upNextFilterSummary}
            onClose={() => setTonightsPick(null)}
            onReroll={() => drawTonightsPick(tonightsPick?.id)}
            onStartWatching={handleStartWatchingFromPick}
            onOpenDetails={(selected) => {
              setTonightsPick(null);
              setDetailsItem(selected);
            }}
          />
        )}
      </Suspense>
      </div>
    </div>
  );
}
