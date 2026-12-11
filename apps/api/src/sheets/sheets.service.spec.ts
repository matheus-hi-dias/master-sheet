import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import type { SheetWithTemplate } from './guards/sheet-owner.guard';
import { SheetsService } from './sheets.service';

type PrismaMock = {
  template: {
    findUnique: jest.Mock;
  };
  sheet: {
    create: jest.Mock;
    findMany: jest.Mock;
    count: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
  tag: {
    deleteMany: jest.Mock;
  };
  $queryRaw: jest.Mock;
  $transaction: jest.Mock;
};

const structure = {
  system: 'dnd5e',
  version: 1,
  tabs: [
    {
      id: 'main',
      label: 'Main',
      sections: [
        {
          id: 'core',
          title: 'Core',
          fields: [
            { id: 'str', label: 'Strength', type: 'number' as const },
            { id: 'hp', label: 'HP', type: 'number' as const },
            {
              id: 'str_mod',
              label: 'STR Mod',
              type: 'formula' as const,
              expression: 'floor((str - 10) / 2)',
              dependencies: ['str'],
            },
          ],
        },
      ],
    },
  ],
};

const now = new Date('2026-11-29T00:00:00.000Z');

describe('SheetsService', () => {
  let prisma: PrismaMock;
  let service: SheetsService;

  beforeEach(() => {
    prisma = {
      template: {
        findUnique: jest.fn(),
      },
      sheet: {
        create: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      tag: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      $queryRaw: jest.fn(),
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation(
      (fn: (tx: PrismaMock) => Promise<unknown>) => fn(prisma),
    );
    service = new SheetsService(prisma as unknown as PrismaService);
  });

  it('creates a sheet from a public template, strips formula keys, and computes formulas', async () => {
    prisma.template.findUnique.mockResolvedValue({
      id: 'tpl-1',
      name: 'D&D 5e',
      system: 'dnd5e',
      version: 1,
      structure,
      isPublic: true,
      authorId: 'other-user',
    });
    prisma.sheet.create.mockResolvedValue({
      id: 'sheet-1',
      character: 'Aragorn',
      data: { str: 16 },
      userId: 'user-1',
      templateId: 'tpl-1',
      createdAt: now,
      updatedAt: now,
    });

    const result = await service.create('user-1', {
      templateId: 'tpl-1',
      character: ' Aragorn ',
      data: { str: 16, str_mod: 999 },
      tags: [' Ranger ', 'ranger', 'Strider'],
    });

    expect(prisma.sheet.create).toHaveBeenCalledWith({
      data: {
        character: 'Aragorn',
        data: { str: 16 },
        userId: 'user-1',
        templateId: 'tpl-1',
        tags: {
          connectOrCreate: [
            { where: { name: 'ranger' }, create: { name: 'ranger' } },
            { where: { name: 'strider' }, create: { name: 'strider' } },
          ],
        },
      },
      include: {
        tags: { select: { id: true, name: true } },
      },
    });
    expect(result.data).toEqual({ str: 16 });
    expect(result.computed).toEqual({ str_mod: 3 });
  });

  it('throws NotFoundException or ForbiddenException when template is missing or private to another user', async () => {
    prisma.template.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.create('user-1', { templateId: 'missing', character: 'Hero' }),
    ).rejects.toThrow(NotFoundException);

    prisma.template.findUnique.mockResolvedValueOnce({
      id: 'tpl-private',
      isPublic: false,
      authorId: 'other-user',
      structure,
    });
    await expect(
      service.create('user-1', {
        templateId: 'tpl-private',
        character: 'Hero',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects invalid sheet data with BadRequestException and structured issues', async () => {
    prisma.template.findUnique.mockResolvedValue({
      id: 'tpl-1',
      name: 'D&D 5e',
      system: 'dnd5e',
      version: 1,
      structure,
      isPublic: true,
      authorId: 'user-1',
    });

    await expect(
      service.create('user-1', {
        templateId: 'tpl-1',
        character: 'Hero',
        data: { str: 'not-a-number' },
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.sheet.create).not.toHaveBeenCalled();
  });

  it('lists paginated sheets scoped to current user', async () => {
    prisma.sheet.findMany.mockResolvedValue([
      {
        id: 'sheet-1',
        character: 'Gandalf',
        data: { str: 10 },
        userId: 'user-1',
        templateId: 'tpl-1',
        template: { id: 'tpl-1', name: 'D&D 5e', system: 'dnd5e' },
        createdAt: now,
        updatedAt: now,
      },
    ]);
    prisma.sheet.count.mockResolvedValue(1);

    const res = await service.findAll('user-1', {
      search: 'gandalf',
      page: 1,
      limit: 10,
    });

    expect(res.data).toHaveLength(1);
    expect(res.data[0].character).toBe('Gandalf');
    expect(res.meta).toEqual({ total: 1, page: 1, limit: 10, totalPages: 1 });
  });

  it('merges partial data via JSONB query and recalculates computed fields', async () => {
    const existing: SheetWithTemplate = {
      id: 'sheet-1',
      character: 'Aragorn',
      data: { str: 16, hp: 40 },
      userId: 'user-1',
      templateId: 'tpl-1',
      createdAt: now,
      updatedAt: now,
      template: {
        id: 'tpl-1',
        name: 'D&D 5e',
        system: 'dnd5e',
        version: 1,
        structure,
      },
    };

    prisma.$queryRaw.mockResolvedValue([
      {
        id: 'sheet-1',
        character: 'Aragorn',
        data: { str: 18, hp: 40 },
        userId: 'user-1',
        templateId: 'tpl-1',
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const updated = await service.update(existing, {
      data: { str: 18, str_mod: 123 },
    });

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(updated.data).toEqual({ str: 18, hp: 40 });
    expect(updated.computed).toEqual({ str_mod: 4 });
  });

  it('validates the merged payload on partial PATCH update before persisting', async () => {
    const existing: SheetWithTemplate = {
      id: 'sheet-1',
      character: 'Aragorn',
      data: { str: 16 },
      userId: 'user-1',
      templateId: 'tpl-1',
      createdAt: now,
      updatedAt: now,
      template: {
        id: 'tpl-1',
        name: 'D&D 5e',
        system: 'dnd5e',
        version: 1,
        structure,
      },
    };

    await expect(
      service.update(existing, { data: { hp: 'invalid-hp' } }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('deletes an owned sheet and sweeps orphaned tags', async () => {
    prisma.sheet.delete.mockResolvedValue({ id: 'sheet-1' });
    await service.remove('sheet-1');
    expect(prisma.sheet.delete).toHaveBeenCalledWith({
      where: { id: 'sheet-1' },
    });
    expect(prisma.tag.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('filters sheets with tagMode=and and updates sheet tags with orphan sweep', async () => {
    prisma.sheet.findMany.mockResolvedValue([]);
    prisma.sheet.count.mockResolvedValue(0);

    await service.findAll('user-1', {
      tags: ' Campaign-1 , Boss ',
      tagMode: 'and',
    });

    expect(prisma.sheet.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: [
            { tags: { some: { name: 'campaign-1' } } },
            { tags: { some: { name: 'boss' } } },
          ],
        }),
      }),
    );

    const existing: SheetWithTemplate = {
      id: 'sheet-1',
      character: 'Aragorn',
      data: { str: 16 },
      userId: 'user-1',
      templateId: 'tpl-1',
      createdAt: now,
      updatedAt: now,
      tags: [{ id: 't1', name: 'old' }],
      template: {
        id: 'tpl-1',
        name: 'D&D 5e',
        system: 'dnd5e',
        version: 1,
        structure,
      },
    };
    prisma.sheet.update.mockResolvedValue({
      ...existing,
      tags: [{ id: 't2', name: 'active' }],
    });

    const updated = await service.update(existing, { tags: [' Active '] });
    expect(updated.tags).toEqual([{ id: 't2', name: 'active' }]);
    expect(prisma.tag.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('sweeps orphaned tags using the transaction client inside $transaction during tag updates', async () => {
    const existing: SheetWithTemplate = {
      id: 'sheet-1',
      character: 'Aragorn',
      data: { str: 16 },
      userId: 'user-1',
      templateId: 'tpl-1',
      createdAt: now,
      updatedAt: now,
      tags: [{ id: 't1', name: 'old' }],
      template: {
        id: 'tpl-1',
        name: 'D&D 5e',
        system: 'dnd5e',
        version: 1,
        structure,
      },
    };
    const txTagDeleteMany = jest.fn().mockResolvedValue({ count: 1 });
    const txSheetUpdate = jest.fn().mockResolvedValue({
      ...existing,
      tags: [{ id: 't2', name: 'active' }],
    });
    prisma.$transaction.mockImplementationOnce(
      (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          sheet: { update: txSheetUpdate },
          tag: { deleteMany: txTagDeleteMany },
          $queryRaw: prisma.$queryRaw,
        }),
    );

    await service.update(existing, { tags: ['active'] });

    expect(txTagDeleteMany).toHaveBeenCalledTimes(1);
    expect(prisma.tag.deleteMany).not.toHaveBeenCalled();
  });
});
