import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  PaginatedResult,
  SheetData,
  SheetDetail,
  SheetSummary,
  Tag,
  TemplateStructure,
} from '@master-sheet/contracts';
import {
  computeStructureFormulas,
  stripFormulaKeys,
} from '@master-sheet/sheet-engine/formula';
import { validateSheetData } from '@master-sheet/sheet-engine/validation';
import {
  buildTagConnectOrCreate,
  buildTagFilterConditions,
  sweepOrphanTags,
} from '../common/utils/tag-persistence';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import type { CreateSheetDto } from './dto/create-sheet.dto';
import type { ListSheetsQueryDto } from './dto/list-sheets-query.dto';
import type { UpdateSheetDto } from './dto/update-sheet.dto';
import type { SheetWithTemplate } from './guards/sheet-owner.guard';
import {
  SHEET_TAG_SELECT,
  SHEET_TEMPLATE_DETAIL_SELECT,
  SHEET_TEMPLATE_SUMMARY_SELECT,
} from './sheets.select';

interface SheetRow {
  id: string;
  character: string;
  data: unknown;
  userId: string;
  templateId: string;
  createdAt: Date;
  updatedAt: Date;
  tags?: Tag[];
}

function asRecord(value: unknown): SheetData {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as SheetData;
  }
  return {};
}

function toSheetSummary(
  row: SheetRow & {
    template?: { id: string; name: string; system: string };
  },
): SheetSummary {
  return {
    id: row.id,
    character: row.character,
    data: asRecord(row.data),
    userId: row.userId,
    templateId: row.templateId,
    template: row.template
      ? {
          id: row.template.id,
          name: row.template.name,
          system: row.template.system,
        }
      : undefined,
    tags: row.tags ?? [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toSheetDetail(sheet: SheetWithTemplate): SheetDetail {
  const structure = sheet.template.structure as TemplateStructure;
  const rawData = asRecord(sheet.data);
  const data = stripFormulaKeys(rawData, structure);
  const computed = computeStructureFormulas(structure, data);

  return {
    id: sheet.id,
    character: sheet.character,
    data,
    computed,
    userId: sheet.userId,
    templateId: sheet.templateId,
    tags: sheet.tags ?? [],
    template: {
      id: sheet.template.id,
      name: sheet.template.name,
      system: sheet.template.system,
      version: sheet.template.version,
      structure,
    },
    createdAt: sheet.createdAt.toISOString(),
    updatedAt: sheet.updatedAt.toISOString(),
  };
}

@Injectable()
export class SheetsService {
  constructor(private readonly prisma: PrismaService) {}

  private validateData(
    structure: TemplateStructure,
    candidate: SheetData,
  ): SheetData {
    const validation = validateSheetData(structure, candidate);

    if (!validation.ok) {
      throw new BadRequestException({
        message: 'Invalid sheet data',
        issues: validation.issues,
      });
    }

    return validation.data;
  }

  async create(userId: string, dto: CreateSheetDto): Promise<SheetDetail> {
    const template = await this.prisma.template.findUnique({
      where: { id: dto.templateId },
      select: {
        ...SHEET_TEMPLATE_DETAIL_SELECT,
        isPublic: true,
        authorId: true,
      },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    if (!template.isPublic && template.authorId !== userId) {
      throw new ForbiddenException('You do not have access to this template');
    }

    const structure = template.structure as unknown as TemplateStructure;
    const sanitized = stripFormulaKeys(dto.data ?? {}, structure);
    const validatedData = this.validateData(structure, sanitized);

    const tagConnections = buildTagConnectOrCreate(dto.tags);

    const created = await this.prisma.sheet.create({
      data: {
        character: dto.character.trim(),
        data: validatedData as Prisma.InputJsonValue,
        userId,
        templateId: template.id,
        ...(tagConnections.length > 0
          ? { tags: { connectOrCreate: tagConnections } }
          : {}),
      },
      include: {
        tags: { select: SHEET_TAG_SELECT },
      },
    });

    return toSheetDetail({
      ...created,
      template: {
        id: template.id,
        name: template.name,
        system: template.system,
        version: template.version,
        structure: template.structure,
      },
    });
  }

  async findAll(
    userId: string,
    query: ListSheetsQueryDto,
  ): Promise<PaginatedResult<SheetSummary>> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;
    const search = query.search?.trim();

    const tagConditions = buildTagFilterConditions(
      query.tags,
      query.tagMode === 'and' ? 'and' : 'or',
    );

    const where: Prisma.SheetWhereInput = {
      userId,
      ...(query.templateId ? { templateId: query.templateId } : {}),
      ...(search
        ? {
            character: {
              contains: search,
              mode: 'insensitive',
            },
          }
        : {}),
      ...(tagConditions.length > 0 ? { AND: tagConditions } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.sheet.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          tags: {
            select: SHEET_TAG_SELECT,
          },
          template: {
            select: SHEET_TEMPLATE_SUMMARY_SELECT,
          },
        },
      }),
      this.prisma.sheet.count({ where }),
    ]);

    return {
      data: rows.map(toSheetSummary),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  findOne(sheet: SheetWithTemplate): SheetDetail {
    return toSheetDetail(sheet);
  }

  async update(
    sheet: SheetWithTemplate,
    dto: UpdateSheetDto,
  ): Promise<SheetDetail> {
    const structure = sheet.template.structure as TemplateStructure;
    const nextCharacter =
      dto.character !== undefined ? dto.character.trim() : undefined;
    const sanitizedDelta =
      dto.data !== undefined
        ? stripFormulaKeys(dto.data, structure)
        : undefined;

    let validatedDelta: Record<string, unknown> | undefined;
    if (sanitizedDelta !== undefined) {
      const mergedForValidation = {
        ...stripFormulaKeys(asRecord(sheet.data), structure),
        ...sanitizedDelta,
      };
      const validatedMerged = this.validateData(structure, mergedForValidation);
      validatedDelta = {};
      for (const key of Object.keys(sanitizedDelta)) {
        if (Object.prototype.hasOwnProperty.call(validatedMerged, key)) {
          validatedDelta[key] = validatedMerged[key];
        }
      }
    }

    const tagConnections =
      dto.tags !== undefined ? buildTagConnectOrCreate(dto.tags) : undefined;

    if (
      validatedDelta === undefined &&
      nextCharacter === undefined &&
      tagConnections === undefined
    ) {
      return toSheetDetail(sheet);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      let currentRow: SheetRow | undefined;

      if (validatedDelta !== undefined) {
        const [merged] = await tx.$queryRaw<SheetRow[]>`
          UPDATE "Sheet"
          SET
            "data" = COALESCE("data", '{}'::jsonb) || ${JSON.stringify(validatedDelta)}::jsonb,
            "character" = COALESCE(${nextCharacter ?? null}, "character"),
            "updatedAt" = NOW()
          WHERE "id" = ${sheet.id}
          RETURNING "id", "character", "data", "userId", "templateId", "createdAt", "updatedAt"
        `;
        currentRow = merged;
      }

      if (
        tagConnections !== undefined ||
        (validatedDelta === undefined && nextCharacter !== undefined)
      ) {
        const prismaUpdated = await tx.sheet.update({
          where: { id: sheet.id },
          data: {
            ...(validatedDelta === undefined && nextCharacter !== undefined
              ? { character: nextCharacter }
              : {}),
            ...(tagConnections !== undefined
              ? {
                  tags: {
                    set: [],
                    connectOrCreate: tagConnections,
                  },
                }
              : {}),
          },
          include: {
            tags: { select: SHEET_TAG_SELECT },
          },
        });

        currentRow = currentRow
          ? {
              ...currentRow,
              tags: prismaUpdated.tags,
              updatedAt: prismaUpdated.updatedAt,
            }
          : prismaUpdated;
      }

      if (tagConnections !== undefined) {
        await sweepOrphanTags(tx);
      }

      return currentRow;
    });

    if (!updated) {
      return toSheetDetail(sheet);
    }

    return toSheetDetail({
      ...updated,
      tags: updated.tags ?? sheet.tags ?? [],
      template: sheet.template,
    });
  }

  async remove(sheetId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.sheet.delete({
        where: { id: sheetId },
      });
      await sweepOrphanTags(tx);
    });
  }
}
