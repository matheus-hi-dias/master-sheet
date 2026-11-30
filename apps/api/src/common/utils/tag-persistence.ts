import { normalizeTags, type TagFilterMode } from '@master-sheet/contracts';
import type { PrismaService } from '../../prisma/prisma.service';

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
): Record<string, unknown>[] {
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

export async function sweepOrphanTags(prisma: PrismaService): Promise<void> {
  await prisma.tag.deleteMany({
    where: {
      templates: { none: {} },
      sheets: { none: {} },
    },
  });
}
