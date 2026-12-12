import { Injectable } from '@nestjs/common';
import { normalizeTagName, type Tag } from '@master-sheet/contracts';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { ListTagsQueryDto } from './dto/list-tags-query.dto';

@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}

  async findByScope(userId: string, query: ListTagsQueryDto): Promise<Tag[]> {
    const search = query.search ? normalizeTagName(query.search) : '';

    const scopeFilter: Prisma.TagWhereInput =
      query.scope === 'template'
        ? {
            templates: {
              some: {
                OR: [{ isPublic: true }, { authorId: userId }],
              },
            },
          }
        : {
            sheets: {
              some: {
                userId,
              },
            },
          };

    const where: Prisma.TagWhereInput = search
      ? {
          AND: [
            scopeFilter,
            {
              name: {
                contains: search,
                mode: 'insensitive',
              },
            },
          ],
        }
      : scopeFilter;

    return this.prisma.tag.findMany({
      where,
      select: {
        id: true,
        name: true,
      },
      orderBy: { name: 'asc' },
      take: 50,
    });
  }
}
