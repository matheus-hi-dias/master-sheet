import { normalizeTags, type TagFilterMode } from '@master-sheet/contracts';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';

type PrismaDbClient = Pick<PrismaClient, 'tag'>;

export function buildTagConnectOrCreate(tags: readonly string[] = []) {
  return normalizeTags(tags).map((name) => ({
    where: { name },
    create: { name },
  }));
}

export function parseCsvTags(raw?: string): string[] {
  if (!raw) {
    return [];
  }
  return normalizeTags(raw.split(','));
}

export function buildTagFilterConditions(
  rawTags?: string,
  tagMode: TagFilterMode = 'or',
): Array<{
  tags: { some: { name: string } | { name: { in: string[] } } };
}> {
  const tagList = parseCsvTags(rawTags);
  if (tagList.length === 0) {
    return [];
  }

  if (tagMode === 'and') {
    return tagList.map((name) => ({
      tags: {
        some: { name },
      },
    }));
  }

  return [
    {
      tags: {
        some: {
          name: { in: tagList },
        },
      },
    },
  ];
}

export async function sweepOrphanTags(
  db: PrismaDbClient | Prisma.TransactionClient,
): Promise<void> {
  await db.tag.deleteMany({
    where: {
      templates: { none: {} },
      sheets: { none: {} },
    },
  });
}
