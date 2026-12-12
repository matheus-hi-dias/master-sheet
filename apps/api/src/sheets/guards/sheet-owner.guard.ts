import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import type { ActiveUser } from '../../auth/types/auth.types';
import {
  SHEET_TAG_SELECT,
  SHEET_TEMPLATE_DETAIL_SELECT,
} from '../sheets.select';

export interface SheetWithTemplate {
  id: string;
  character: string;
  data: unknown;
  userId: string;
  templateId: string;
  createdAt: Date;
  updatedAt: Date;
  tags?: Array<{ id: string; name: string }>;
  template: {
    id: string;
    name: string;
    system: string;
    version: number;
    structure: unknown;
  };
}

export type SheetRequest = Request & {
  user: ActiveUser;
  sheet?: SheetWithTemplate;
};

@Injectable()
export class SheetOwnerGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SheetRequest>();
    const user = request.user;
    const sheetId = request.params.id as string;

    if (!user || !sheetId) {
      return false;
    }

    if (!isUUID(sheetId)) {
      throw new BadRequestException('Validation failed (uuid is expected)');
    }

    const sheet = await this.prisma.sheet.findUnique({
      where: { id: sheetId },
      include: {
        tags: {
          select: SHEET_TAG_SELECT,
        },
        template: {
          select: SHEET_TEMPLATE_DETAIL_SELECT,
        },
      },
    });

    if (!sheet) {
      throw new NotFoundException('Sheet not found');
    }

    if (sheet.userId !== user.userId) {
      throw new ForbiddenException('You are not the owner of this sheet');
    }

    // Attach the pre-fetched record so controllers/services avoid a second query.
    request.sheet = sheet;

    return true;
  }
}
