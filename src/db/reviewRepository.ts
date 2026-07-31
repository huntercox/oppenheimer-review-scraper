import type { PrismaClient } from '@prisma/client';
import type { NormalizedReview } from '../domain/models.js';
import { contentHash } from '../utils/hash.js';

export async function upsertCollectedReview(
  db: PrismaClient,
  movieId: string,
  incoming: NormalizedReview,
): Promise<'created' | 'updated' | 'unchanged'> {
  const hash = contentHash(incoming.reviewText);
  const existing =
    (incoming.sourceRecordId
      ? await db.review.findUnique({
          where: {
            source_sourceRecordId: {
              source: incoming.source,
              sourceRecordId: incoming.sourceRecordId,
            },
          },
        })
      : null) ??
    (incoming.canonicalUrl
      ? await db.review.findFirst({ where: { canonicalUrl: incoming.canonicalUrl } })
      : null) ??
    (await db.review.findFirst({ where: { contentHash: hash } }));

  const data = { ...incoming, metadata: incoming.metadata as any, movieId, contentHash: hash };
  if (!existing) {
    await db.review.create({ data });
    return 'created';
  }
  if (existing.contentHash === hash) {
    await db.review.update({
      where: { id: existing.id },
      data: { collectedAt: incoming.collectedAt },
    });
    return 'unchanged';
  }
  await db.$transaction([
    db.reviewVersion.create({
      data: {
        reviewId: existing.id,
        reviewText: existing.reviewText,
        contentHash: existing.contentHash,
        metadata: existing.metadata as any,
        collectedAt: existing.collectedAt,
      },
    }),
    db.review.update({ where: { id: existing.id }, data }),
  ]);
  return 'updated';
}
