import { createHash } from 'node:crypto';

export function normalizeContent(text: string): string {
  return text.normalize('NFKC').replace(/\s+/g, ' ').trim();
}

export function contentHash(text: string): string {
  return createHash('sha256').update(normalizeContent(text), 'utf8').digest('hex');
}
