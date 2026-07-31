import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { TmdbAdapter } from '../src/sources/tmdb/adapter.js';

const fixture = async (name: string) =>
  readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
describe('TMDB adapter', () => {
  it('identifies a movie, paginates, and normalizes reviews', async () => {
    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input));
      const body = url.pathname.endsWith('/search/movie')
        ? await fixture('tmdb-search.json')
        : await fixture(`tmdb-reviews-page-${url.searchParams.get('page')}.json`);
      return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    const adapter = new TmdbAdapter({
      accessToken: 'test-token',
      baseUrl: 'https://tmdb.test/3',
      fetchImpl,
      baseDelayMs: 1,
    });
    const movie = await adapter.identifyMovie({ title: 'Oppenheimer', releaseYear: 2023 });
    const raw = [];
    for await (const review of adapter.collectReviews(movie)) raw.push(review);
    expect(movie.tmdbId).toBe(872585);
    expect(raw).toHaveLength(2);
    expect(adapter.normalizeReview(raw[0])).toMatchObject({
      source: 'tmdb',
      sourceRecordId: 'review-1',
      numericScore: 8,
      scoreScale: 10,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
  it('reports missing credentials helpfully', () =>
    expect(() => new TmdbAdapter().validateConfiguration()).toThrow('TMDB_ACCESS_TOKEN'));
});
