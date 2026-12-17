import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  MediaBucket,
  MediaCategory,
  MediaItem,
  MediaType,
  SeasonMapEntry,
} from '../types/media';
import { db, handleFirestoreError, OperationType } from './firebase';

export const MEDIA_COLLECTION = 'media_items';

const SNAPSHOT_KEY_PREFIX = 'watchvault_snapshot_';
const LAST_UID_KEY = 'watchvault_last_uid';

export function buildMediaDocId(uid: string, mediaType: MediaType, tmdbId: number): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'user';
  return `wv_${safeUid}_${mediaType}_${tmdbId}`;
}

function toTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function sanitizeSeasonsMap(raw: unknown): SeasonMapEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 150)
    .map((s) => ({
      seasonNumber: Math.max(1, Math.floor(Number((s as SeasonMapEntry)?.seasonNumber) || 1)),
      episodeCount: Math.max(0, Math.floor(Number((s as SeasonMapEntry)?.episodeCount) || 0)),
    }))
    .sort((a, b) => a.seasonNumber - b.seasonNumber);
}

export function sanitizeCustomTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    const cleaned = String(entry ?? '').trim().slice(0, 30);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= 15) break;
  }
  return result;
}

export function loadOfflineSnapshot(uid?: string | null): MediaItem[] {
  try {
    const targetUid = uid || localStorage.getItem(LAST_UID_KEY);
    if (!targetUid) return [];
    const raw = localStorage.getItem(`${SNAPSHOT_KEY_PREFIX}${targetUid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let pendingSnapshotId: number | null = null;

export function cancelPendingOfflineSnapshot(): void {
  const win = typeof window !== 'undefined' ? window : null;
  if (!win || pendingSnapshotId === null) return;
  if ('cancelIdleCallback' in win) {
    (win as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(pendingSnapshotId);
  } else {
    clearTimeout(pendingSnapshotId);
  }
  pendingSnapshotId = null;
}

export function clearAllLocalWatchVaultData(uid?: string | null): void {
  cancelPendingOfflineSnapshot();
  try {
    const keysToRemove = [
      'watchvault_pin_token',
      'watchvault_source_tags',
      'watchvault_custom_tags',
      'watchvault_upnext_sort',
      LAST_UID_KEY,
    ];
    if (uid) {
      keysToRemove.push(`${SNAPSHOT_KEY_PREFIX}${uid}`);
    }
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(SNAPSHOT_KEY_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const key of new Set(keysToRemove)) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function saveOfflineSnapshot(uid: string, items: MediaItem[]): void {
  const win = typeof window !== 'undefined' ? window : null;
  if (!win) return;

  const commit = () => {
    pendingSnapshotId = null;
    try {
      localStorage.setItem(LAST_UID_KEY, uid);
      localStorage.setItem(`${SNAPSHOT_KEY_PREFIX}${uid}`, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  };

  cancelPendingOfflineSnapshot();

  if ('requestIdleCallback' in win) {
    pendingSnapshotId = (
      win as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }
    ).requestIdleCallback(commit, { timeout: 1200 });
  } else {
    pendingSnapshotId = setTimeout(commit, 60) as unknown as number;
  }
}

export function subscribeToMediaItems(
  uid: string,
  onItems: (items: MediaItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, MEDIA_COLLECTION),
    where('ownerId', '==', uid),
    limit(500)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: MediaItem[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId || uid),
          tmdbId: Number(d.tmdbId),
          mediaType: d.mediaType === 'tv' ? 'tv' : 'movie',
          category: (['Movie', 'TV Show', 'Animation'].includes(d.category)
            ? d.category
            : d.mediaType === 'tv'
            ? 'TV Show'
            : 'Movie') as MediaCategory,
          title: String(d.title || 'Untitled'),
          posterPath: String(d.posterPath || ''),
          releaseYear: String(d.releaseYear || ''),
          bucket: (['watching', 'waiting', 'up_next', 'watched'].includes(d.bucket)
            ? d.bucket
            : 'up_next') as MediaBucket,
          currentSeason: Number(d.currentSeason ?? 1),
          currentEpisode: Number(d.currentEpisode ?? 0),
          seasonsMap: sanitizeSeasonsMap(d.seasonsMap),
          seriesStatus: String(d.seriesStatus || ''),
          collectionId: typeof d.collectionId === 'number' ? d.collectionId : null,
          collectionName: typeof d.collectionName === 'string' ? d.collectionName : null,
          sequelInfo: typeof d.sequelInfo === 'string' ? d.sequelInfo : null,
          memoryNote: String(d.memoryNote || ''),
          sourceTag: String(d.sourceTag || ''),
          watchedOrder: typeof d.watchedOrder === 'number' ? d.watchedOrder : null,
          completedAt: d.completedAt ? toTimestampMs(d.completedAt) : null,
          updatedAt: toTimestampMs(d.updatedAt) || Date.now(),
          hasNewRelease: Boolean(d.hasNewRelease),
          customTags: sanitizeCustomTags(d.customTags),
          nextReleaseDate:
            typeof d.nextReleaseDate === 'string' && d.nextReleaseDate.trim()
              ? d.nextReleaseDate.trim()
              : null,
          nextReleaseLabel:
            typeof d.nextReleaseLabel === 'string' && d.nextReleaseLabel.trim()
              ? d.nextReleaseLabel.trim()
              : null,
          lastCheckedAt: d.lastCheckedAt ? toTimestampMs(d.lastCheckedAt) : null,
          rewatchCount:
            typeof d.rewatchCount === 'number' && d.rewatchCount >= 0
              ? Math.min(500, Math.floor(d.rewatchCount))
              : 0,
          lastRewatchedAt: d.lastRewatchedAt ? toTimestampMs(d.lastRewatchedAt) : null,
        };
      });

      saveOfflineSnapshot(uid, items);
      onItems(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, MEDIA_COLLECTION);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export interface CreateMediaPayload {
  tmdbId: number;
  mediaType: MediaType;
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
  watchedOrder: number | null;
  customTags?: string[];
  nextReleaseDate?: string | null;
  nextReleaseLabel?: string | null;
}

export async function createMediaItem(uid: string, payload: CreateMediaPayload): Promise<string> {
  const id = buildMediaDocId(uid, payload.mediaType, payload.tmdbId);
  const docRef = doc(db, MEDIA_COLLECTION, id);
  const isWatched = payload.bucket === 'watched';

  const record = {
    id,
    ownerId: uid,
    tmdbId: Math.floor(payload.tmdbId),
    mediaType: payload.mediaType,
    category: payload.category,
    title: clampStr(payload.title, 300) || 'Untitled',
    posterPath: clampStr(payload.posterPath, 300),
    releaseYear: clampStr(payload.releaseYear, 10),
    bucket: payload.bucket,
    currentSeason: Math.max(0, Math.min(500, Math.floor(payload.currentSeason))),
    currentEpisode: Math.max(0, Math.min(5000, Math.floor(payload.currentEpisode))),
    seasonsMap: sanitizeSeasonsMap(payload.seasonsMap),
    seriesStatus: clampStr(payload.seriesStatus, 60),
    collectionId: payload.collectionId ? Math.floor(payload.collectionId) : null,
    collectionName: payload.collectionName ? clampStr(payload.collectionName, 200) : null,
    sequelInfo: payload.sequelInfo ? clampStr(payload.sequelInfo, 400) : null,
    memoryNote: clampStr(payload.memoryNote, 1000),
    sourceTag: clampStr(payload.sourceTag, 50),
    watchedOrder: isWatched ? Math.max(1, Math.floor(payload.watchedOrder || 1)) : null,
    completedAt: isWatched ? serverTimestamp() : null,
    updatedAt: serverTimestamp(),
    hasNewRelease: false,
    customTags: sanitizeCustomTags(payload.customTags),
    nextReleaseDate: payload.nextReleaseDate ? clampStr(payload.nextReleaseDate, 20) : null,
    nextReleaseLabel: payload.nextReleaseLabel ? clampStr(payload.nextReleaseLabel, 200) : null,
    lastCheckedAt: serverTimestamp(),
    rewatchCount: 0,
    lastRewatchedAt: null,
  };

  try {
    await setDoc(docRef, record);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${MEDIA_COLLECTION}/${id}`);
  }
}

export async function updateItemProgress(
  itemId: string,
  currentSeason: number,
  currentEpisode: number
): Promise<void> {
  const docRef = doc(db, MEDIA_COLLECTION, itemId);
  try {
    await updateDoc(docRef, {
      currentSeason: Math.max(0, Math.min(500, Math.floor(currentSeason))),
      currentEpisode: Math.max(0, Math.min(5000, Math.floor(currentEpisode))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${MEDIA_COLLECTION}/${itemId}`);
  }
}

export async function updateItemMemoryNote(itemId: string, memoryNote: string): Promise<void> {
  const docRef = doc(db, MEDIA_COLLECTION, itemId);
  try {
    await updateDoc(docRef, {
      memoryNote: clampStr(memoryNote, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${MEDIA_COLLECTION}/${itemId}`);
  }
}

export async function updateItemCustomTags(itemId: string, customTags: string[]): Promise<void> {
  const docRef = doc(db, MEDIA_COLLECTION, itemId);
  try {
    await updateDoc(docRef, {
      customTags: sanitizeCustomTags(customTags),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${MEDIA_COLLECTION}/${itemId}`);
  }
}

export async function incrementItemRewatch(itemId: string): Promise<void> {
  const docRef = doc(db, MEDIA_COLLECTION, itemId);
  try {
    await updateDoc(docRef, {
      rewatchCount: increment(1),
      lastRewatchedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${MEDIA_COLLECTION}/${itemId}`);
  }
}

export async function moveItemToBucket(
  item: MediaItem,
  targetBucket: MediaBucket,
  nextWatchedOrder: number,
  overrides?: { currentSeason?: number; currentEpisode?: number; hasNewRelease?: boolean }
): Promise<void> {
  const docRef = doc(db, MEDIA_COLLECTION, item.id);
  const movingToWatched = targetBucket === 'watched';

  const nextSeason = overrides?.currentSeason ?? item.currentSeason;
  const nextEpisode = overrides?.currentEpisode ?? item.currentEpisode;

  try {
    await updateDoc(docRef, {
      bucket: targetBucket,
      currentSeason: Math.max(0, Math.min(500, Math.floor(nextSeason))),
      currentEpisode: Math.max(0, Math.min(5000, Math.floor(nextEpisode))),
      watchedOrder: movingToWatched ? (item.watchedOrder ?? nextWatchedOrder) : null,
      completedAt: movingToWatched ? serverTimestamp() : null,
      hasNewRelease: overrides?.hasNewRelease ?? false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${MEDIA_COLLECTION}/${item.id}`);
  }
}

export async function updateWaitingTmdbInfo(
  itemId: string,
  updates: {
    seasonsMap: SeasonMapEntry[];
    seriesStatus: string;
    collectionId: number | null;
    collectionName: string | null;
    sequelInfo: string | null;
    hasNewRelease: boolean;
    nextReleaseDate: string | null;
    nextReleaseLabel: string | null;
  }
): Promise<void> {
  const docRef = doc(db, MEDIA_COLLECTION, itemId);
  try {
    await updateDoc(docRef, {
      seasonsMap: sanitizeSeasonsMap(updates.seasonsMap),
      seriesStatus: clampStr(updates.seriesStatus, 60),
      collectionId: updates.collectionId ? Math.floor(updates.collectionId) : null,
      collectionName: updates.collectionName ? clampStr(updates.collectionName, 200) : null,
      sequelInfo: updates.sequelInfo ? clampStr(updates.sequelInfo, 400) : null,
      hasNewRelease: Boolean(updates.hasNewRelease),
      nextReleaseDate: updates.nextReleaseDate ? clampStr(updates.nextReleaseDate, 20) : null,
      nextReleaseLabel: updates.nextReleaseLabel ? clampStr(updates.nextReleaseLabel, 200) : null,
      lastCheckedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${MEDIA_COLLECTION}/${itemId}`);
  }
}

export async function updateMediaItemDetails(
  item: MediaItem,
  updates: {
    category: MediaCategory;
    bucket: MediaBucket;
    currentSeason: number;
    currentEpisode: number;
    memoryNote: string;
    sourceTag: string;
    customTags: string[];
    rewatchCount?: number;
  },
  nextWatchedOrder: number
): Promise<void> {
  const docRef = doc(db, MEDIA_COLLECTION, item.id);
  const isWatched = updates.bucket === 'watched';
  const nextRewatchCount =
    typeof updates.rewatchCount === 'number'
      ? Math.max(0, Math.min(500, Math.floor(updates.rewatchCount)))
      : Math.max(0, Math.min(500, Math.floor(item.rewatchCount ?? 0)));

  try {
    await updateDoc(docRef, {
      category: updates.category,
      title: clampStr(item.title, 300),
      posterPath: clampStr(item.posterPath, 300),
      releaseYear: clampStr(item.releaseYear, 10),
      bucket: updates.bucket,
      currentSeason: Math.max(0, Math.min(500, Math.floor(updates.currentSeason))),
      currentEpisode: Math.max(0, Math.min(5000, Math.floor(updates.currentEpisode))),
      seasonsMap: sanitizeSeasonsMap(item.seasonsMap),
      seriesStatus: clampStr(item.seriesStatus, 60),
      collectionId: item.collectionId,
      collectionName: item.collectionName ? clampStr(item.collectionName, 200) : null,
      sequelInfo: item.sequelInfo ? clampStr(item.sequelInfo, 400) : null,
      memoryNote: clampStr(updates.memoryNote, 1000),
      sourceTag: clampStr(updates.sourceTag, 50),
      watchedOrder: isWatched ? (item.watchedOrder ?? nextWatchedOrder) : null,
      completedAt: isWatched
        ? item.completedAt
          ? Timestamp.fromMillis(toTimestampMs(item.completedAt))
          : serverTimestamp()
        : null,
      hasNewRelease: Boolean(item.hasNewRelease),
      customTags: sanitizeCustomTags(updates.customTags),
      nextReleaseDate: item.nextReleaseDate ? clampStr(item.nextReleaseDate, 20) : null,
      nextReleaseLabel: item.nextReleaseLabel ? clampStr(item.nextReleaseLabel, 200) : null,
      rewatchCount: nextRewatchCount,
      lastRewatchedAt: item.lastRewatchedAt
        ? Timestamp.fromMillis(toTimestampMs(item.lastRewatchedAt))
        : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${MEDIA_COLLECTION}/${item.id}`);
  }
}

export async function removeMediaItem(itemId: string): Promise<void> {
  const docRef = doc(db, MEDIA_COLLECTION, itemId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${MEDIA_COLLECTION}/${itemId}`);
  }
}

export async function deleteAllUserMediaItems(uid: string): Promise<number> {
  let deletedCount = 0;

  while (true) {
    let snapshot;
    try {
      const q = query(
        collection(db, MEDIA_COLLECTION),
        where('ownerId', '==', uid),
        limit(400)
      );
      snapshot = await getDocs(q);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, MEDIA_COLLECTION);
    }

    if (!snapshot || snapshot.empty) {
      break;
    }

    const batch = writeBatch(db);
    for (const docSnap of snapshot.docs) {
      batch.delete(docSnap.ref);
    }

    try {
      await batch.commit();
      deletedCount += snapshot.size;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, MEDIA_COLLECTION);
    }

    if (snapshot.size < 400) {
      break;
    }
  }

  return deletedCount;
}

export async function importBackupMediaItems(
  uid: string,
  rawItems: unknown[],
  existingItems: MediaItem[]
): Promise<{ imported: number; skipped: number }> {
  const existingByTmdb = new Map<string, MediaItem>();
  let maxWatchedOrder = 0;

  for (const item of existingItems) {
    existingByTmdb.set(`${item.mediaType}:${item.tmdbId}`, item);
    if (typeof item.watchedOrder === 'number' && item.watchedOrder > maxWatchedOrder) {
      maxWatchedOrder = item.watchedOrder;
    }
  }

  let imported = 0;
  let skipped = 0;
  const validOps: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') {
      skipped += 1;
      continue;
    }
    const r = raw as Record<string, unknown>;
    const tmdbId = Number(r.tmdbId);
    const mediaType: MediaType | null =
      r.mediaType === 'movie' || r.mediaType === 'tv' ? r.mediaType : null;
    const title = clampStr(r.title, 300);

    if (!Number.isInteger(tmdbId) || tmdbId <= 0 || !mediaType || !title) {
      skipped += 1;
      continue;
    }

    const existing = existingByTmdb.get(`${mediaType}:${tmdbId}`);
    const id = existing ? existing.id : buildMediaDocId(uid, mediaType, tmdbId);
    const bucket: MediaBucket = ['watching', 'waiting', 'up_next', 'watched'].includes(
      String(r.bucket)
    )
      ? (String(r.bucket) as MediaBucket)
      : 'up_next';

    const category: MediaCategory = ['Movie', 'TV Show', 'Animation'].includes(String(r.category))
      ? (String(r.category) as MediaCategory)
      : mediaType === 'tv'
      ? 'TV Show'
      : 'Movie';

    const isWatched = bucket === 'watched';
    let watchedOrder: number | null = null;
    if (isWatched) {
      const rawOrder = Number(r.watchedOrder);
      if (Number.isInteger(rawOrder) && rawOrder >= 1) {
        watchedOrder = rawOrder;
        if (rawOrder > maxWatchedOrder) maxWatchedOrder = rawOrder;
      } else {
        maxWatchedOrder += 1;
        watchedOrder = maxWatchedOrder;
      }
    }

    const completedMs = toTimestampMs(r.completedAt);

    const data: Record<string, unknown> = {
      id,
      ownerId: uid,
      tmdbId,
      mediaType,
      category,
      title,
      posterPath: clampStr(r.posterPath, 300),
      releaseYear: clampStr(r.releaseYear, 10),
      bucket,
      currentSeason: Math.max(0, Math.min(500, Math.floor(Number(r.currentSeason ?? 1)))),
      currentEpisode: Math.max(0, Math.min(5000, Math.floor(Number(r.currentEpisode ?? 0)))),
      seasonsMap: sanitizeSeasonsMap(r.seasonsMap),
      seriesStatus: clampStr(r.seriesStatus, 60),
      collectionId:
        typeof r.collectionId === 'number' && r.collectionId > 0 ? Math.floor(r.collectionId) : null,
      collectionName: r.collectionName ? clampStr(r.collectionName, 200) : null,
      sequelInfo: r.sequelInfo ? clampStr(r.sequelInfo, 400) : null,
      memoryNote: clampStr(r.memoryNote, 1000),
      sourceTag: clampStr(r.sourceTag, 50),
      watchedOrder,
      completedAt: isWatched
        ? completedMs > 0
          ? Timestamp.fromMillis(completedMs)
          : serverTimestamp()
        : null,
      updatedAt: serverTimestamp(),
      hasNewRelease: Boolean(r.hasNewRelease),
      customTags: sanitizeCustomTags(r.customTags),
      nextReleaseDate: r.nextReleaseDate ? clampStr(r.nextReleaseDate, 20) : null,
      nextReleaseLabel: r.nextReleaseLabel ? clampStr(r.nextReleaseLabel, 200) : null,
      lastCheckedAt: null,
      rewatchCount:
        typeof r.rewatchCount === 'number' && Number.isFinite(r.rewatchCount) && r.rewatchCount >= 0
          ? Math.min(500, Math.floor(r.rewatchCount))
          : 0,
      lastRewatchedAt:
        toTimestampMs(r.lastRewatchedAt) > 0
          ? Timestamp.fromMillis(toTimestampMs(r.lastRewatchedAt))
          : null,
    };

    validOps.push({ ref: doc(db, MEDIA_COLLECTION, id), data });
    imported += 1;
  }

  // Commit in batches of 400 to respect Firestore 500-op batch limits
  for (let i = 0; i < validOps.length; i += 400) {
    const batch = writeBatch(db);
    const chunk = validOps.slice(i, i + 400);
    for (const op of chunk) {
      batch.set(op.ref, op.data);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, MEDIA_COLLECTION);
    }
  }

  return { imported, skipped };
}
