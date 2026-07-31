#!/usr/bin/env node
import { Command } from 'commander';
import { prisma } from '../db/client.js';
import { config } from '../config/env.js';
import { TmdbAdapter } from '../sources/tmdb/adapter.js';
import { collectFromAdapter } from '../sources/collect.js';
import { exportReviews } from '../exports/exporters.js';

const program = new Command()
  .name('oppenheimer-corpus')
  .description('Local movie-review research corpus CLI')
  .version('0.1.0');
const output = (value: unknown) => console.log(JSON.stringify(value, null, 2));
const number = (value: string) => Number(value);

program
  .command('movie:add')
  .requiredOption('--id <id>')
  .requiredOption('--title <title>')
  .requiredOption('--year <year>', 'release year', number)
  .option('--tmdb-id <id>', 'TMDB ID', number)
  .option('--imdb-id <id>')
  .action(async (o) =>
    output(
      await prisma.movie.create({
        data: { id: o.id, title: o.title, releaseYear: o.year, tmdbId: o.tmdbId, imdbId: o.imdbId },
      }),
    ),
  );
program
  .command('movie:list')
  .action(async () =>
    output(await prisma.movie.findMany({ orderBy: [{ releaseYear: 'desc' }, { title: 'asc' }] })),
  );
program
  .command('collect:tmdb')
  .requiredOption('--movie <id>')
  .action(async (o) =>
    output(
      await collectFromAdapter(
        prisma,
        o.movie,
        new TmdbAdapter({ accessToken: config.tmdbAccessToken, baseUrl: config.tmdbApiBaseUrl }),
      ),
    ),
  );
program
  .command('reviews:list')
  .option('--movie <id>')
  .option('--source <source>')
  .option('--limit <count>', 'maximum rows', number, 20)
  .action(async (o) =>
    output(
      await prisma.review.findMany({
        where: { movieId: o.movie, source: o.source },
        take: o.limit,
        orderBy: { collectedAt: 'desc' },
        select: {
          id: true,
          source: true,
          author: true,
          title: true,
          publishedAt: true,
          excerpt: true,
          canonicalUrl: true,
        },
      }),
    ),
  );
program
  .command('reviews:show')
  .argument('<id>')
  .action(async (id) => {
    const review = await prisma.review.findUnique({
      where: { id },
      include: {
        movie: true,
        themes: { include: { theme: true } },
        versions: { orderBy: { supersededAt: 'desc' } },
      },
    });
    if (!review) throw new Error(`Review not found: ${id}`);
    output(review);
  });
program
  .command('reviews:search')
  .argument('<query>')
  .option('--movie <id>')
  .option('--limit <count>', 'maximum rows', number, 20)
  .action(async (query, o) =>
    output(
      await prisma.review.findMany({
        where: {
          movieId: o.movie,
          OR: [
            { reviewText: { contains: query } },
            { title: { contains: query } },
            { author: { contains: query } },
          ],
        },
        take: o.limit,
        orderBy: { publishedAt: 'desc' },
        select: { id: true, source: true, author: true, title: true, excerpt: true },
      }),
    ),
  );
program
  .command('reviews:tag')
  .argument('<review-id>')
  .argument('<theme-slug>')
  .option('--relevance <value>', '0 to 1', number)
  .option('--notes <text>')
  .option('--assigned-by <name>', 'assignment provenance', 'manual')
  .action(async (reviewId, slug, o) => {
    if (o.relevance != null && (o.relevance < 0 || o.relevance > 1))
      throw new Error('Relevance must be between 0 and 1');
    const theme = await prisma.themeTag.findUniqueOrThrow({ where: { slug } });
    output(
      await prisma.reviewTheme.upsert({
        where: { reviewId_themeId: { reviewId, themeId: theme.id } },
        update: { relevance: o.relevance, notes: o.notes, assignedBy: o.assignedBy },
        create: {
          reviewId,
          themeId: theme.id,
          relevance: o.relevance,
          notes: o.notes,
          assignedBy: o.assignedBy,
        },
      }),
    );
  });
program
  .command('reviews:untag')
  .argument('<review-id>')
  .argument('<theme-slug>')
  .action(async (reviewId, slug) => {
    const theme = await prisma.themeTag.findUniqueOrThrow({ where: { slug } });
    await prisma.reviewTheme.delete({
      where: { reviewId_themeId: { reviewId, themeId: theme.id } },
    });
    console.log(`Removed ${slug} from ${reviewId}`);
  });
program
  .command('themes:list')
  .option('--review <id>')
  .action(async (o) =>
    output(
      o.review
        ? await prisma.reviewTheme.findMany({
            where: { reviewId: o.review },
            include: { theme: true },
            orderBy: { theme: { slug: 'asc' } },
          })
        : await prisma.themeTag.findMany({ orderBy: { slug: 'asc' } }),
    ),
  );
for (const format of ['json', 'csv', 'markdown'] as const)
  program
    .command(`export:${format}`)
    .requiredOption('--movie <id>')
    .requiredOption('--output <path>')
    .action(async (o) =>
      console.log(
        `Exported ${await exportReviews(prisma, o.movie, format, o.output)} reviews to ${o.output}`,
      ),
    );
program
  .command('runs:list')
  .option('--source <source>')
  .option('--limit <count>', 'maximum rows', number, 20)
  .action(async (o) =>
    output(
      await prisma.collectionRun.findMany({
        where: { source: o.source },
        take: o.limit,
        orderBy: { startedAt: 'desc' },
      }),
    ),
  );

program
  .parseAsync()
  .catch((error) => {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
