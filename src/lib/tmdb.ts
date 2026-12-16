import { TMDBMovieDetails, TMDBSearchResult, TMDBTVDetails } from '../types/media';

export function getPosterUrl(posterPath: string | null | undefined): string | null {
  if (!posterPath || !posterPath.trim()) return null;
  return `https://image.tmdb.org/t/p/w342${posterPath}`;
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
