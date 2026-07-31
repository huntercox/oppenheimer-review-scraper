# Oppenheimer Review Corpus

A local TypeScript CLI for collecting permitted review records about Christopher Nolan's _Oppenheimer_ (2023), normalizing them into a source-independent SQLite corpus, preserving provenance, manually applying qualitative themes, and exporting research datasets. It deliberately does not perform sentiment analysis or LLM classification.

## Setup

Requirements: Node.js 22+, pnpm, and a TMDB API Read Access Token.

```bash
corepack enable
pnpm install
cp .env.example .env
pnpm db:deploy
pnpm db:seed
pnpm cli movie:list
```

The default database is `data/reviews.db`. Prisma resolves SQLite paths relative to `prisma/schema.prisma`, which is why the default URL is `file:../data/reviews.db`.

For TMDB, create an API Read Access Token in your TMDB account settings and set `TMDB_ACCESS_TOKEN` in `.env`. This is the long bearer token, not the shorter v3 API key. `TMDB_API_BASE_URL` is configurable primarily for testing.

## Commands

```text
pnpm cli movie:add --id ID --title TITLE --year YEAR [--tmdb-id ID] [--imdb-id ID]
pnpm cli movie:list
pnpm cli collect:tmdb --movie MOVIE_ID
pnpm cli reviews:list [--movie ID] [--source SOURCE] [--limit N]
pnpm cli reviews:show REVIEW_ID
pnpm cli reviews:search QUERY [--movie ID] [--limit N]
pnpm cli reviews:tag REVIEW_ID THEME_SLUG [--relevance 0..1] [--notes TEXT] [--assigned-by NAME]
pnpm cli reviews:untag REVIEW_ID THEME_SLUG
pnpm cli themes:list [--review REVIEW_ID]
pnpm cli export:json --movie ID --output PATH
pnpm cli export:csv --movie ID --output PATH
pnpm cli export:markdown --movie ID --output PATH
pnpm cli runs:list [--source SOURCE] [--limit N]
```

Examples:

```bash
pnpm cli collect:tmdb --movie oppenheimer-2023
pnpm cli reviews:list --source tmdb --limit 20
pnpm cli reviews:search "Japanese victims"
pnpm cli reviews:tag REVIEW_ID moral-emphasis --relevance 0.9
pnpm cli themes:list --review REVIEW_ID
pnpm cli export:json --movie oppenheimer-2023 --output data/oppenheimer.json
```

Theme assignment is manual. The seed installs the requested initial controlled vocabulary; collection never assigns tags.

## Database schema

- `Movie` identifies the film locally and with optional TMDB/IMDb identifiers.
- `Review` stores the normalized review record: source identity, canonical URL, author/title/outlet, dates, score and scale, full text and excerpt, language/type, source metadata, and normalized-content SHA-256 hash.
- `ReviewVersion` stores superseded text, hash, metadata, and collection timestamp whenever a known source record changes.
- `CollectionRun` audits each collection attempt and its status, counts, timestamps, and error.
- `ThemeTag` defines the manual vocabulary.
- `ReviewTheme` joins reviews and tags with optional relevance/notes plus `assignedBy` and assignment time.

The Prisma model is in `prisma/schema.prisma`; the checked-in initial migration creates the complete SQLite schema.

## Provenance, changes, and deduplication

Adapters return normalized values but never write to the database. The collection service records the source, source record ID, canonical URL, collection time, source-specific metadata, and content hash. It looks for duplicates in this order:

1. `(source, sourceRecordId)` when the source provides an ID
2. canonical URL
3. SHA-256 of Unicode- and whitespace-normalized review text

An unchanged match only refreshes `collectedAt`. If the stable identity matches but text has changed, the prior text, content hash, metadata, and collection timestamp are copied into `ReviewVersion` before the current record is updated. Thus source edits remain auditable and review text is never silently overwritten. JSON exports include versions and manual themes.

## Adding an API adapter

Implement `SourceAdapter<RawType>` from `src/domain/models.ts` under `src/sources/<source>/`. Provide:

- `validateConfiguration()` for credentials and required settings
- `identifyMovie()` to resolve source IDs
- async `collectReviews()` for pagination and raw records
- `normalizeReview()` returning a source-independent record

Use native `fetch`; `fetchWithRetry` provides timeouts, exponential backoff, and retry handling. Add mocked response fixtures and tests, then connect the adapter to the collection service and a CLI command. Database writes belong in the collection/repository layer, not the adapter.

## Adding a permitted Playwright adapter

Extend `PlaywrightSourceAdapter` and supply adapter-specific selectors and a start URL. Optional configuration includes a pagination callback, inter-page delay, page/review limits, headless or visible browser mode, custom browser factory, and failure-capture directory. Canonical links are resolved against the current page. Extraction failures capture a full-page PNG and HTML snapshot under `data/captures/`.

`FixtureReviewAdapter` and `tests/fixtures/reviews.html` demonstrate this architecture entirely against a local file. Site-specific scrapers for IMDb, Rotten Tomatoes, Letterboxd, and Metacritic are intentionally not included because access rules and page behavior require source-by-source legal and technical review rather than assumptions in a generic starter.

Before adding any adapter, review the source's current terms of service and robots policy and obtain any permission that is required. CAPTCHA, authentication-wall, paywall, rate-limit, and bot-protection bypasses are outside this project's scope. An adapter should fail clearly when ordinary permitted access is unavailable.

## Development

```bash
pnpm format
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Playwright fixture tests require Chromium once: `pnpm exec playwright install chromium`. The project uses native `fetch`, Vitest, ESLint flat config, Prettier, Prisma, and strict TypeScript. A Dockerfile is omitted because the tool is intentionally local, requires a persistent SQLite file, and gains no clear value from containerization at this stage.
