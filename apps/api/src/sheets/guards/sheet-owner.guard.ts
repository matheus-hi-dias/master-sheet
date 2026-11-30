import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import type { ActiveUser } from '../../auth/types/auth.types';

export interface SheetWithTemplate {
  id: string;
  character: string;
  data: unknown;
  userId: string;
  templateId: string;
  createdAt: Date;
  updatedAt: Date;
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

    const sheet = await this.prisma.sheet.findUnique({
      where: { id: sheetId },
      include: {
        template: {
          select: {
            id: true,
            name: true,
            system: true,
            version: true,
            structure: true,
          },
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
