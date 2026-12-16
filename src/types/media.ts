export type MediaType = 'movie' | 'tv';

export type MediaCategory = 'Movie' | 'TV Show' | 'Animation';

export type MediaBucket = 'watching' | 'waiting' | 'up_next' | 'watched';

export interface SeasonMapEntry {
  seasonNumber: number;
  episodeCount: number;
}

export interface MediaItem {
  id: string;
  ownerId: string;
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
  completedAt: string | number | null;
  updatedAt: string | number;
  hasNewRelease?: boolean;
  customTags?: string[];
  nextReleaseDate?: string | null;
  nextReleaseLabel?: string | null;
  lastCheckedAt?: number | null;
  rewatchCount?: number;
  lastRewatchedAt?: number | null;
}

export interface TMDBSearchResult {
  tmdbId: number;
  mediaType: MediaType;
  category: MediaCategory;
  title: string;
  posterPath: string;
  releaseYear: string;
  overview: string;
}

export interface TMDBTVDetails {
  tmdbId: number;
  title: string;
  posterPath: string;
  releaseYear: string;
  category: MediaCategory;
  numberOfSeasons: number;
  numberOfEpisodes: number;
  seriesStatus: string;
  nextEpisodeToAir: {
    air_date?: string;
    episode_number?: number;
    season_number?: number;
    name?: string;
  } | null;
  seasonsMap: SeasonMapEntry[];
}

export interface TMDBCollectionPart {
  tmdbId: number;
  title: string;
  releaseDate: string;
  posterPath: string;
  isReleased: boolean;
}

export interface TMDBMovieDetails {
  tmdbId: number;
  title: string;
  posterPath: string;
  releaseYear: string;
  category: MediaCategory;
  seriesStatus: string;
  collectionId: number | null;
  collectionName: string | null;
  sequelInfo: string | null;
  hasReleasedSequel: boolean;
  collectionParts: TMDBCollectionPart[];
}

export interface TMDBTrailerInfo {
  key: string;
  name: string;
  type: string;
}

export interface TMDBCastMember {
  id: number;
  name: string;
  character: string;
  profilePath: string;
}

export interface TMDBRichDetails {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  tagline: string;
  overview: string;
  posterPath: string;
  backdropPath: string;
  releaseYear: string;
  runtime: number | null;
  voteAverage: number | null;
  genres: string[];
  trailer: TMDBTrailerInfo | null;
  cast: TMDBCastMember[];
  collectionName: string | null;
  collectionParts: TMDBCollectionPart[];
}

export interface TMDBEpisodeEntry {
  episodeNumber: number;
  name: string;
  runtime: number | null;
  airDate: string;
}

export interface TMDBSeasonEpisodes {
  seasonNumber: number;
  name: string;
  airDate: string;
  episodes: TMDBEpisodeEntry[];
}

export type UpNextSortMode = 'newest' | 'oldest' | 'title_asc' | 'release_year';

export const DEFAULT_SOURCE_TAGS = ['Laptop', 'Phone', 'Flash Drive', 'Web'] as const;

export const DEFAULT_CUSTOM_TAGS = ['4K', 'Weekend', 'Rewatch', 'Binge'] as const;
