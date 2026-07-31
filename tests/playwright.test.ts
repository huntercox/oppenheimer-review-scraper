import { describe, expect, it } from 'vitest';
import { FixtureReviewAdapter } from '../src/sources/playwright/fixtureAdapter.js';

describe('Playwright fixture adapter', () => {
  it('extracts normalized reviews only from a local HTML fixture', async () => {
    const url = new URL('./fixtures/reviews.html', import.meta.url).toString();
    const adapter = new FixtureReviewAdapter(url);
    const raw = [];
    for await (const item of adapter.collectReviews({ title: 'Oppenheimer', releaseYear: 2023 }))
      raw.push(item);
    expect(raw).toHaveLength(2);
    expect(raw[0]).toMatchObject({ sourceRecordId: 'local-1', author: 'Fixture Critic' });
    expect(adapter.normalizeReview(raw[0])).toMatchObject({
      numericScore: 4,
      scoreScale: 5,
      sourceType: 'web-review',
    });
  });
});
