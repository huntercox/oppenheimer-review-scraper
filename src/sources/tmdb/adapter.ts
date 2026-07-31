import type { MovieIdentity, NormalizedReview, SourceAdapter } from '../../domain/models.js';
import { fetchWithRetry, type RetryOptions } from '../../utils/retry.js';
import type { TmdbReview, TmdbReviewsResponse, TmdbSearchResponse } from './types.js';

export interface TmdbOptions extends RetryOptions {
  accessToken?: string;
  baseUrl?: string;
}

export class TmdbAdapter implements SourceAdapter<TmdbReview> {
  readonly source = 'tmdb';
  private readonly token?: string;
  private readonly baseUrl: string;
  constructor(private readonly options: TmdbOptions = {}) {
    this.token = options.accessToken;
    this.baseUrl = options.baseUrl ?? 'https://api.themoviedb.org/3';
  }
  validateConfiguration() {
    if (!this.token)
      throw new Error(
        'TMDB_ACCESS_TOKEN is required. Copy .env.example to .env and add an API Read Access Token.',
      );
  }
  private async get<T>(pathname: string, params: Record<string, string> = {}): Promise<T> {
    this.validateConfiguration();
    const url = new URL(`${this.baseUrl}${pathname}`);
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
    const response = await fetchWithRetry(
      url.toString(),
      { headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/json' } },
      this.options,
    );
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(
        `TMDB request ${pathname} failed (${response.status}): ${detail.slice(0, 500)}`,
      );
    }
    return (await response.json()) as T;
  }
  async identifyMovie(movie: MovieIdentity): Promise<MovieIdentity> {
    if (movie.tmdbId) return movie;
    const result = await this.get<TmdbSearchResponse>('/search/movie', {
      query: movie.title,
      year: String(movie.releaseYear),
    });
    const match =
      result.results.find((item) => item.release_date?.startsWith(String(movie.releaseYear))) ??
      result.results[0];
    if (!match)
      throw new Error(`TMDB found no movie matching ${movie.title} (${movie.releaseYear})`);
    return { ...movie, title: match.title, tmdbId: match.id };
  }
  async *collectReviews(movie: MovieIdentity): AsyncIterable<TmdbReview> {
    if (!movie.tmdbId) throw new Error('TMDB movie ID is required before collecting reviews');
    let page = 1;
    do {
      const result = await this.get<TmdbReviewsResponse>(`/movie/${movie.tmdbId}/reviews`, {
        page: String(page),
      });
      yield* result.results;
      if (page >= result.total_pages) break;
      page++;
    } while (true);
  }
  normalizeReview(raw: TmdbReview): NormalizedReview {
    const rating = raw.author_details?.rating;
    return {
      source: this.source,
      sourceRecordId: raw.id,
      canonicalUrl: raw.url ?? null,
      author: raw.author_details?.name || raw.author || raw.author_details?.username || null,
      title: null,
      outlet: null,
      publishedAt: raw.created_at ? new Date(raw.created_at) : null,
      collectedAt: new Date(),
      numericScore: rating ?? null,
      scoreScale: rating == null ? null : 10,
      reviewText: raw.content.trim(),
      excerpt: raw.content.trim().slice(0, 280) || null,
      language: null,
      sourceType: 'user-review',
      metadata: { updatedAt: raw.updated_at ?? null, authorDetails: raw.author_details ?? {} },
    };
  }
}
