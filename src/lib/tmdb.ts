import {
  MediaType,
  TMDBMovieDetails,
  TMDBRichDetails,
  TMDBSearchResult,
  TMDBSeasonEpisodes,
  TMDBTVDetails,
} from '../types/media';

export function getPosterUrl(posterPath: string | null | undefined): string | null {
  if (!posterPath || !posterPath.trim()) return null;
  return `https://image.tmdb.org/t/p/w342${posterPath}`;
}

export function getBackdropUrl(backdropPath: string | null | undefined): string | null {
  if (!backdropPath || !backdropPath.trim()) return null;
  return `https://image.tmdb.org/t/p/w780${backdropPath}`;
}

export function getProfileUrl(profilePath: string | null | undefined): string | null {
  if (!profilePath || !profilePath.trim()) return null;
  return `https://image.tmdb.org/t/p/w185${profilePath}`;
}

export async function searchTmdb(query: string): Promise<TMDBSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const res = await fetch(`/api/tmdb/search?query=${encodeURIComponent(trimmed)}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'TMDB search failed');
  }
  return Array.isArray(data?.results) ? data.results : [];
}

export async function fetchTmdbTvDetails(tmdbId: number): Promise<TMDBTVDetails> {
  const res = await fetch(`/api/tmdb/tv/${tmdbId}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to fetch TV show details');
  }
  return data;
}

export async function fetchTmdbMovieDetails(tmdbId: number): Promise<TMDBMovieDetails> {
  const res = await fetch(`/api/tmdb/movie/${tmdbId}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to fetch movie details');
  }
  return data;
}

export async function fetchTmdbRichDetails(
  mediaType: MediaType,
  tmdbId: number
): Promise<TMDBRichDetails> {
  const res = await fetch(`/api/tmdb/rich/${mediaType}/${tmdbId}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to fetch title details');
  }
  return data;
}

export async function fetchTmdbSeasonEpisodes(
  tmdbId: number,
  seasonNumber: number
): Promise<TMDBSeasonEpisodes> {
  const res = await fetch(`/api/tmdb/tv/${tmdbId}/season/${seasonNumber}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to fetch season episodes');
  }
  return data;
}
