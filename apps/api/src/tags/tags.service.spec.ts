import type { PrismaService } from '../prisma/prisma.service';
import { TagsService } from './tags.service';

describe('TagsService', () => {
  let prisma: { tag: { findMany: jest.Mock } };
  let service: TagsService;

  beforeEach(() => {
    prisma = {
      tag: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    service = new TagsService(prisma as unknown as PrismaService);
  });

  it('queries public and own templates when scope is template', async () => {
    await service.findByScope('user-1', {
      scope: 'template',
      search: ' D&D ',
    });

    expect(prisma.tag.findMany).toHaveBeenCalledWith({
      where: {
        AND: [
          {
            templates: {
              some: {
                OR: [{ isPublic: true }, { authorId: 'user-1' }],
              },
            },
          },
          {
            name: {
              contains: 'd&d',
              mode: 'insensitive',
            },
          },
        ],
      },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
      take: 50,
    });
  });

  it('queries only the current user sheets when scope is sheet', async () => {
    await service.findByScope('user-1', { scope: 'sheet' });

    expect(prisma.tag.findMany).toHaveBeenCalledWith({
      where: {
        sheets: {
          some: {
            userId: 'user-1',
          },
        },
      },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
      take: 50,
    });
  });
});
