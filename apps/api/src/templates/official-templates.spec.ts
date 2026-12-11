import {
  OFFICIAL_AUTHOR_EMAIL,
  OFFICIAL_AUTHOR_NAME,
  OFFICIAL_TEMPLATE_CATALOG,
  loadOfficialTemplates,
  seedOfficialTemplates,
  type OfficialSeedPrismaClient,
} from './official-templates';

describe('official system templates & idempotent seed', () => {
  it('loads and validates all four canonical official templates from public/templates', () => {
    const loaded = loadOfficialTemplates();
    expect(loaded).toHaveLength(4);
    expect(loaded.map((item) => item.entry.system)).toEqual([
      'dnd5e',
      'vampire_v5',
      'tormenta20',
      'coc7e',
    ]);
  });

  it('creates official templates on an empty database and updates them idempotently without duplicates', async () => {
    const upsertUser = jest
      .fn()
      .mockResolvedValue({ id: 'official-author-id' });
    const findFirstTemplate = jest.fn();
    const createTemplate = jest.fn().mockResolvedValue({ id: 'created-id' });
    const updateTemplate = jest.fn().mockResolvedValue({ id: 'existing-id' });

    const prismaMock = {
      user: { upsert: upsertUser },
      template: {
        findFirst: findFirstTemplate,
        create: createTemplate,
        update: updateTemplate,
      },
    } as unknown as OfficialSeedPrismaClient;

    findFirstTemplate.mockResolvedValue(null);

    const firstRun = await seedOfficialTemplates(prismaMock, {
      passwordHash: 'fixed-hash',
    });

    expect(firstRun).toEqual({
      created: 4,
      updated: 0,
      systems: ['dnd5e', 'vampire_v5', 'tormenta20', 'coc7e'],
    });
    expect(upsertUser).toHaveBeenCalledWith({
      where: { email: OFFICIAL_AUTHOR_EMAIL },
      update: { name: OFFICIAL_AUTHOR_NAME, emailVerified: true },
      create: {
        email: OFFICIAL_AUTHOR_EMAIL,
        name: OFFICIAL_AUTHOR_NAME,
        emailVerified: true,
        password: 'fixed-hash',
      },
    });
    expect(createTemplate).toHaveBeenCalledTimes(4);
    expect(updateTemplate).not.toHaveBeenCalled();

    for (const call of createTemplate.mock.calls) {
      const payload = call[0]?.data;
      expect(payload).toMatchObject({
        isOfficial: true,
        isPublic: true,
        authorId: 'official-author-id',
      });
    }

    jest.clearAllMocks();
    upsertUser.mockResolvedValue({ id: 'official-author-id' });
    for (const entry of OFFICIAL_TEMPLATE_CATALOG) {
      findFirstTemplate.mockResolvedValueOnce({
        id: `existing-${entry.system}`,
      });
    }

    const secondRun = await seedOfficialTemplates(prismaMock, {
      passwordHash: 'fixed-hash',
    });

    expect(secondRun).toEqual({
      created: 0,
      updated: 4,
      systems: ['dnd5e', 'vampire_v5', 'tormenta20', 'coc7e'],
    });
    expect(createTemplate).not.toHaveBeenCalled();
    expect(updateTemplate).toHaveBeenCalledTimes(4);
    expect(updateTemplate.mock.calls[0]?.[0]).toMatchObject({
      where: { id: 'existing-dnd5e' },
      data: expect.objectContaining({
        isOfficial: true,
        isPublic: true,
        tags: {
          set: [],
          connectOrCreate: expect.arrayContaining([
            { where: { name: 'dnd5e' }, create: { name: 'dnd5e' } },
          ]),
        },
      }),
    });
  });
});
