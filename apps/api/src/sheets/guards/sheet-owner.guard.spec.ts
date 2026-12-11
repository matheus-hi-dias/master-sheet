import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  type ExecutionContext,
} from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import { SheetOwnerGuard, type SheetRequest } from './sheet-owner.guard';

const SHEET_ID = '00000000-0000-4000-8000-000000000001';

function createContext(request: Partial<SheetRequest>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('SheetOwnerGuard', () => {
  let prisma: { sheet: { findUnique: jest.Mock } };
  let guard: SheetOwnerGuard;
  const user = { userId: 'user-1', email: 'a@b.com', jti: 'jti-1' };

  beforeEach(() => {
    prisma = {
      sheet: {
        findUnique: jest.fn(),
      },
    };
    guard = new SheetOwnerGuard(prisma as unknown as PrismaService);
  });

  it('throws BadRequestException before querying Prisma when :id is not a valid UUID', async () => {
    const req: Partial<SheetRequest> = {
      user,
      params: { id: 'not-a-uuid' },
    };

    await expect(guard.canActivate(createContext(req))).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.sheet.findUnique).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when sheet does not exist', async () => {
    prisma.sheet.findUnique.mockResolvedValue(null);
    const req: Partial<SheetRequest> = {
      user,
      params: { id: SHEET_ID },
    };

    await expect(guard.canActivate(createContext(req))).rejects.toThrow(
      NotFoundException,
    );
  });

  it('throws ForbiddenException when user does not own the sheet', async () => {
    prisma.sheet.findUnique.mockResolvedValue({
      id: SHEET_ID,
      userId: 'other-user',
    });
    const req: Partial<SheetRequest> = {
      user,
      params: { id: SHEET_ID },
    };

    await expect(guard.canActivate(createContext(req))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('attaches sheet to request and returns true for owner', async () => {
    const sheet = {
      id: SHEET_ID,
      userId: 'user-1',
      template: {
        id: 'tpl-1',
        name: 'D&D 5e',
        system: 'dnd5e',
        version: 1,
        structure: {},
      },
    };
    prisma.sheet.findUnique.mockResolvedValue(sheet);
    const req: Partial<SheetRequest> = {
      user,
      params: { id: SHEET_ID },
    };

    await expect(guard.canActivate(createContext(req))).resolves.toBe(true);
    expect(req.sheet).toBe(sheet);
  });
});
