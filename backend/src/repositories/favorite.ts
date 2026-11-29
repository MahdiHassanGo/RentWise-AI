import { prisma } from '../lib/db';
import { notFound } from '../utils/errors';
import { toPublicPropertyDTO, type PublicPropertyDTO } from './property';

export async function listUserFavorites(userId: string): Promise<PublicPropertyDTO[]> {
  const rows = await prisma.favorite.findMany({
    where: {
      userId,
      property: {
        status: { in: ['AVAILABLE', 'UNAVAILABLE'] },
      },
    },
    orderBy: { createdAt: 'desc' },
    include: {
      property: true,
    },
  });

  const ids = rows.map((r) => r.propertyId);
  const grouped = ids.length
    ? await prisma.review.groupBy({
        by: ['propertyId'],
        where: { propertyId: { in: ids }, moderationStatus: 'APPROVED' },
        _count: { _all: true },
        _avg: { rating: true },
      })
    : [];
  const statsMap = new Map(
    grouped.map((g) => [
      g.propertyId,
      {
        approvedCount: g._count._all,
        averageRating: g._avg.rating !== null ? Number(g._avg.rating.toFixed(2)) : null,
      },
    ]),
  );

  return rows.map((r) =>
    toPublicPropertyDTO(
      r.property,
      statsMap.get(r.propertyId) ?? { approvedCount: 0, averageRating: null },
    ),
  );
}

export async function addUserFavorite(userId: string, propertyId: string): Promise<void> {
  const prop = await prisma.property.findFirst({
    where: { id: propertyId, status: { in: ['AVAILABLE', 'UNAVAILABLE'] } },
    select: { id: true },
  });
  if (!prop) {
    throw notFound('Property not found');
  }

  await prisma.favorite.upsert({
    where: { userId_propertyId: { userId, propertyId } },
    update: {},
    create: { userId, propertyId },
  });
}

export async function removeUserFavorite(userId: string, propertyId: string): Promise<void> {
  const res = await prisma.favorite.deleteMany({
    where: { userId, propertyId },
  });
  if (res.count === 0) {
    throw notFound('Favorite not found');
  }
}
