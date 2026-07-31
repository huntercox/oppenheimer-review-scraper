import { describe, expect, it } from 'vitest';
import { contentHash, normalizeContent } from '../src/utils/hash.js';

describe('content hashing', () => {
  it('normalizes Unicode and whitespace before hashing', () => {
    expect(normalizeContent('  A\n  review  ')).toBe('A review');
    expect(contentHash('A\nreview')).toBe(contentHash(' A  review '));
  });
});
