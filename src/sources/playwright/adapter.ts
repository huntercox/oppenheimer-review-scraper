import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import type { MovieIdentity, NormalizedReview, SourceAdapter } from '../../domain/models.js';

export interface PlaywrightSelectors {
  review: string;
  sourceRecordId?: string;
  canonicalUrl?: string;
  author?: string;
  title?: string;
  outlet?: string;
  publishedAt?: string;
  score?: string;
  text: string;
  excerpt?: string;
  language?: string;
}

export interface ExtractedBrowserReview {
  sourceRecordId: string | null;
  canonicalUrl: string | null;
  author: string | null;
  title: string | null;
  outlet: string | null;
  publishedAt: string | null;
  score: string | null;
  text: string;
  excerpt: string | null;
  language: string | null;
  pageUrl: string;
}

export interface PlaywrightAdapterOptions {
  startUrl: (movie: MovieIdentity) => string;
  selectors: PlaywrightSelectors;
  nextPage?: (page: Page, pageNumber: number) => Promise<boolean>;
  delayMs?: number;
  maxPages?: number;
  maxReviews?: number;
  headless?: boolean;
  captureDirectory?: string;
  browserFactory?: () => Promise<Browser>;
}

async function optionalText(root: any, selector?: string): Promise<string | null> {
  if (!selector) return null;
  const item = root.locator(selector).first();
  return (await item.count()) ? ((await item.textContent())?.trim() ?? null) : null;
}

export abstract class PlaywrightSourceAdapter implements SourceAdapter<ExtractedBrowserReview> {
  abstract readonly source: string;
  constructor(protected readonly options: PlaywrightAdapterOptions) {}
  validateConfiguration() {
    if (!this.options.startUrl || !this.options.selectors.review || !this.options.selectors.text)
      throw new Error('Playwright adapter requires startUrl, review selector, and text selector');
  }
  async identifyMovie(movie: MovieIdentity) {
    return movie;
  }
  async *collectReviews(movie: MovieIdentity): AsyncIterable<ExtractedBrowserReview> {
    this.validateConfiguration();
    const browser = await (this.options.browserFactory?.() ??
      chromium.launch({ headless: this.options.headless ?? true }));
    const page = await browser.newPage();
    const maxPages = this.options.maxPages ?? 10;
    const maxReviews = this.options.maxReviews ?? 500;
    let yielded = 0;
    try {
      await page.goto(this.options.startUrl(movie));
      for (let pageNumber = 1; pageNumber <= maxPages && yielded < maxReviews; pageNumber++) {
        try {
          const reviews = page.locator(this.options.selectors.review);
          const count = await reviews.count();
          if (!count)
            throw new Error(`No reviews matched selector ${this.options.selectors.review}`);
          for (let index = 0; index < count && yielded < maxReviews; index++) {
            const root = reviews.nth(index);
            const text = await optionalText(root, this.options.selectors.text);
            if (!text) throw new Error(`Review ${index + 1} has no extractable text`);
            const linkSelector = this.options.selectors.canonicalUrl;
            const href = linkSelector
              ? await root.locator(linkSelector).first().getAttribute('href')
              : null;
            yield {
              sourceRecordId: await optionalText(root, this.options.selectors.sourceRecordId),
              canonicalUrl: href ? new URL(href, page.url()).toString() : page.url(),
              author: await optionalText(root, this.options.selectors.author),
              title: await optionalText(root, this.options.selectors.title),
              outlet: await optionalText(root, this.options.selectors.outlet),
              publishedAt: await optionalText(root, this.options.selectors.publishedAt),
              score: await optionalText(root, this.options.selectors.score),
              text,
              excerpt: await optionalText(root, this.options.selectors.excerpt),
              language: await optionalText(root, this.options.selectors.language),
              pageUrl: page.url(),
            };
            yielded++;
          }
          if (!this.options.nextPage || !(await this.options.nextPage(page, pageNumber))) break;
          if (this.options.delayMs) await page.waitForTimeout(this.options.delayMs);
        } catch (error) {
          await this.captureFailure(page, pageNumber);
          throw error;
        }
      }
    } finally {
      await browser.close();
    }
  }
  private async captureFailure(page: Page, pageNumber: number) {
    const directory = this.options.captureDirectory ?? path.resolve('data/captures');
    await mkdir(directory, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const prefix = path.join(directory, `${this.source}-page-${pageNumber}-${stamp}`);
    await Promise.all([
      page.screenshot({ path: `${prefix}.png`, fullPage: true }),
      page.content().then(async (html) => {
        const { writeFile } = await import('node:fs/promises');
        await writeFile(`${prefix}.html`, html);
      }),
    ]);
  }
  normalizeReview(raw: ExtractedBrowserReview): NormalizedReview {
    const scoreParts = raw.score?.match(/([\d.]+)(?:\s*\/\s*([\d.]+))?/);
    return {
      source: this.source,
      sourceRecordId: raw.sourceRecordId,
      canonicalUrl: raw.canonicalUrl,
      author: raw.author,
      title: raw.title,
      outlet: raw.outlet,
      publishedAt: raw.publishedAt ? new Date(raw.publishedAt) : null,
      collectedAt: new Date(),
      numericScore: scoreParts ? Number(scoreParts[1]) : null,
      scoreScale: scoreParts?.[2] ? Number(scoreParts[2]) : null,
      reviewText: raw.text,
      excerpt: raw.excerpt ?? raw.text.slice(0, 280),
      language: raw.language,
      sourceType: 'web-review',
      metadata: { extractedFrom: raw.pageUrl },
    };
  }
}
