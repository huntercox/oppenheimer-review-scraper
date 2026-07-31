export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface MovieIdentity {
  title: string;
  releaseYear: number;
  tmdbId?: number;
  imdbId?: string;
}

export interface ReviewRecord {
  id: string;
  movieId: string;
  source: string;
  sourceRecordId: string | null;
  canonicalUrl: string | null;
  author: string | null;
  title: string | null;
  outlet: string | null;
  publishedAt: Date | null;
  collectedAt: Date;
  numericScore: number | null;
  scoreScale: number | null;
  reviewText: string;
  excerpt: string | null;
  language: string | null;
  sourceType: string;
  metadata: JsonValue;
  contentHash: string;
}

export type NormalizedReview = Omit<ReviewRecord, 'id' | 'movieId' | 'contentHash'>;

export interface SourceAdapter<RawReview = unknown> {
  readonly source: string;
  validateConfiguration(): void | Promise<void>;
  identifyMovie(movie: MovieIdentity): Promise<MovieIdentity>;
  collectReviews(movie: MovieIdentity): AsyncIterable<RawReview>;
  normalizeReview(raw: RawReview): NormalizedReview;
}
