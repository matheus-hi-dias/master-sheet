import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import type { TemplateStructure } from '@master-sheet/contracts';
import { validateTemplateStructure } from '@master-sheet/sheet-engine/validation';
import { buildTagConnectOrCreate } from '../common/utils/tag-persistence';
import type { Prisma, PrismaClient } from '../generated/prisma/client';

export const OFFICIAL_AUTHOR_EMAIL = 'official@mastersheet.local';
export const OFFICIAL_AUTHOR_NAME = 'Master-Sheet';

export interface OfficialTemplateEntry {
  system: string;
  fileName: string;
  name: string;
  description: string;
  tags: readonly string[];
}

export const OFFICIAL_TEMPLATE_CATALOG: readonly OfficialTemplateEntry[] = [
  {
    system: 'dnd5e',
    fileName: 'dnd5e-template.json',
    name: 'D&D 5e — Ficha Oficial',
    description:
      'Ficha oficial de Dungeons & Dragons 5ª Edição com atributos, salvaguardas, perícias, combate, magias e inventário.',
    tags: ['dnd5e', 'd&d', 'fantasia'],
  },
  {
    system: 'vampire_v5',
    fileName: 'vampire-v5-template.json',
    name: 'Vampiro: A Máscara V5 — Ficha Oficial',
    description:
      'Ficha oficial de Vampiro: A Máscara 5ª Edição com atributos em pontos, fome, humanidade, habilidades, disciplinas e crônica.',
    tags: ['vampire_v5', 'vampiro', 'horror'],
  },
  {
    system: 'tormenta20',
    fileName: 'tormenta20-template.json',
    name: 'Tormenta20 — Ficha Oficial',
    description:
      'Ficha oficial de Tormenta20 Edição Jogo do Ano com atributos, PV/PM, defesa, ataques, perícias treinadas e magias.',
    tags: ['tormenta20', 'tormenta', 'fantasia'],
  },
  {
    system: 'coc7e',
    fileName: 'coc7e-template.json',
    name: 'Chamado de Cthulhu 7e — Ficha Oficial',
    description:
      'Ficha oficial de Call of Cthulhu 7ª Edição com características percentuais, sanidade, perícias investigativas, armas e antecedentes.',
    tags: ['coc7e', 'cthulhu', 'investigacao'],
  },
];

export interface LoadedOfficialTemplate {
  entry: OfficialTemplateEntry;
  structure: TemplateStructure;
}

export interface OfficialSeedResult {
  created: number;
  updated: number;
  systems: string[];
}

export type OfficialSeedPrismaClient = Pick<PrismaClient, 'user' | 'template'>;

export function resolvePublicTemplatesDir(
  startDir: string = __dirname,
): string {
  let dir = startDir;
  for (let depth = 0; depth < 8; depth += 1) {
    const candidate = path.join(dir, 'public', 'templates');
    if (fs.existsSync(candidate)) {
      return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      break;
    }
    dir = parent;
  }

  throw new Error(
    `Could not locate public/templates directory starting from "${startDir}"`,
  );
}

export function loadOfficialTemplates(
  templatesDir: string = resolvePublicTemplatesDir(),
): LoadedOfficialTemplate[] {
  return OFFICIAL_TEMPLATE_CATALOG.map((entry) => {
    const filePath = path.join(templatesDir, entry.fileName);
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
    const validation = validateTemplateStructure(raw);

    if (!validation.ok) {
      const summary = validation.issues
        .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
        .join('; ');
      throw new Error(
        `Invalid official template "${entry.fileName}": ${summary}`,
      );
    }

    if (validation.data.system !== entry.system) {
      throw new Error(
        `Official template "${entry.fileName}" declares system "${validation.data.system}" instead of "${entry.system}"`,
      );
    }

    return {
      entry,
      structure: validation.data,
    };
  });
}

export async function seedOfficialTemplates(
  prisma: OfficialSeedPrismaClient,
  options?: { templatesDir?: string; passwordHash?: string },
): Promise<OfficialSeedResult> {
  const templates = loadOfficialTemplates(options?.templatesDir);
  const passwordHash =
    options?.passwordHash ??
    (await bcrypt.hash(randomBytes(32).toString('hex'), 10));

  const author = await prisma.user.upsert({
    where: { email: OFFICIAL_AUTHOR_EMAIL },
    update: {
      name: OFFICIAL_AUTHOR_NAME,
      emailVerified: true,
    },
    create: {
      email: OFFICIAL_AUTHOR_EMAIL,
      name: OFFICIAL_AUTHOR_NAME,
      emailVerified: true,
      password: passwordHash,
    },
  });

  let created = 0;
  let updated = 0;
  const systems: string[] = [];

  for (const { entry, structure } of templates) {
    const existing = await prisma.template.findFirst({
      where: { isOfficial: true, system: entry.system },
      select: { id: true },
    });
    const tagConnections = buildTagConnectOrCreate(entry.tags);

    const baseData = {
      name: entry.name,
      description: entry.description,
      system: entry.system,
      version: structure.version,
      structure: structure as unknown as Prisma.InputJsonValue,
      isPublic: true,
      isOfficial: true,
      authorId: author.id,
    };

    if (existing) {
      await prisma.template.update({
        where: { id: existing.id },
        data: {
          ...baseData,
          tags: {
            set: [],
            connectOrCreate: tagConnections,
          },
        },
      });
      updated += 1;
    } else {
      await prisma.template.create({
        data: {
          ...baseData,
          ...(tagConnections.length > 0
            ? { tags: { connectOrCreate: tagConnections } }
            : {}),
        },
      });
      created += 1;
    }

    systems.push(entry.system);
  }

  return { created, updated, systems };
}
