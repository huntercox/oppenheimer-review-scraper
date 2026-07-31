import type { PrismaClient } from '@prisma/client';
import type { MovieIdentity, SourceAdapter } from '../domain/models.js';
import { upsertCollectedReview } from '../db/reviewRepository.js';

export async function collectFromAdapter(
  db: PrismaClient,
  movieId: string,
  adapter: SourceAdapter,
) {
  const run = await db.collectionRun.create({
    data: { source: adapter.source, status: 'running' },
  });
  let discovered = 0,
    created = 0,
    updated = 0;
  try {
    const movie = await db.movie.findUniqueOrThrow({ where: { id: movieId } });
    const identity: MovieIdentity = {
      title: movie.title,
      releaseYear: movie.releaseYear,
      tmdbId: movie.tmdbId ?? undefined,
      imdbId: movie.imdbId ?? undefined,
    };
    const identified = await adapter.identifyMovie(identity);
    if (identified.tmdbId && identified.tmdbId !== movie.tmdbId)
      await db.movie.update({ where: { id: movieId }, data: { tmdbId: identified.tmdbId } });
    for await (const raw of adapter.collectReviews(identified)) {
      discovered++;
      const result = await upsertCollectedReview(db, movieId, adapter.normalizeReview(raw));
      if (result === 'created') created++;
      if (result === 'updated') updated++;
    }
    await db.collectionRun.update({
      where: { id: run.id },
      data: {
        status: 'completed',
        completedAt: new Date(),
        recordsDiscovered: discovered,
        recordsCreated: created,
        recordsUpdated: updated,
      },
    });
    return { runId: run.id, discovered, created, updated };
  } catch (error) {
    await db.collectionRun.update({
      where: { id: run.id },
      data: {
        status: 'failed',
        completedAt: new Date(),
        recordsDiscovered: discovered,
        recordsCreated: created,
        recordsUpdated: updated,
        errorMessage: error instanceof Error ? error.message : String(error),
      },
    });
    throw error;
  }
}
