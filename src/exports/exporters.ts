import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';

export async function exportReviews(
  db: PrismaClient,
  movieId: string,
  format: 'json' | 'csv' | 'markdown',
  output: string,
) {
  const movie = await db.movie.findUnique({
    where: { id: movieId },
    include: {
      reviews: {
        include: { themes: { include: { theme: true } }, versions: true },
        orderBy: { publishedAt: 'asc' },
      },
    },
  });
  if (!movie) throw new Error(`Movie not found: ${movieId}`);
  let body: string;
  if (format === 'json') body = JSON.stringify(movie, null, 2);
  else if (format === 'csv') {
    const columns = [
      'id',
      'movieId',
      'source',
      'sourceRecordId',
      'canonicalUrl',
      'author',
      'title',
      'outlet',
      'publishedAt',
      'collectedAt',
      'numericScore',
      'scoreScale',
      'reviewText',
      'excerpt',
      'language',
      'sourceType',
      'metadata',
      'contentHash',
      'themes',
    ];
    const quote = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    body = [
      columns.join(','),
      ...movie.reviews.map((r) =>
        columns
          .map((key) =>
            quote(
              key === 'themes'
                ? r.themes.map((t) => t.theme.slug).join('|')
                : key === 'metadata'
                  ? JSON.stringify(r.metadata)
                  : (r as any)[key],
            ),
          )
          .join(','),
      ),
    ].join('\n');
  } else {
    body =
      `# ${movie.title} (${movie.releaseYear}) reviews\n\n` +
      movie.reviews
        .map(
          (r) =>
            `## ${r.title ?? r.author ?? r.id}\n\n- Source: ${r.source}\n- Author: ${r.author ?? 'Unknown'}\n- Published: ${r.publishedAt?.toISOString() ?? 'Unknown'}\n- URL: ${r.canonicalUrl ?? 'Unavailable'}\n- Themes: ${r.themes.map((t) => t.theme.slug).join(', ') || 'None'}\n\n${r.reviewText}\n`,
        )
        .join('\n');
  }
  await mkdir(path.dirname(path.resolve(output)), { recursive: true });
  await writeFile(output, body, 'utf8');
  return movie.reviews.length;
}
