import { PlaywrightSourceAdapter, type PlaywrightAdapterOptions } from './adapter.js';

export class FixtureReviewAdapter extends PlaywrightSourceAdapter {
  readonly source = 'fixture';
  constructor(startUrl: string, overrides: Partial<PlaywrightAdapterOptions> = {}) {
    super({
      startUrl: () => startUrl,
      selectors: {
        review: '[data-review]',
        sourceRecordId: '[data-id]',
        canonicalUrl: 'a.permalink',
        author: '.author',
        title: '.title',
        publishedAt: 'time',
        score: '.score',
        text: '.body',
      },
      maxPages: 1,
      maxReviews: 20,
      ...overrides,
    });
  }
}
