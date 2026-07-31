export interface TmdbMovie {
  id: number;
  title: string;
  release_date?: string;
}
export interface TmdbSearchResponse {
  page: number;
  results: TmdbMovie[];
  total_pages: number;
}
export interface TmdbReview {
  id: string;
  author: string;
  content: string;
  created_at?: string;
  updated_at?: string;
  url?: string;
  author_details?: { name?: string; username?: string; rating?: number | null };
}
export interface TmdbReviewsResponse {
  page: number;
  results: TmdbReview[];
  total_pages: number;
}
