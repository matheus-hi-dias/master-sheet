import {
  ForbiddenException,
  NotFoundException,
  type ExecutionContext,
} from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import { SheetOwnerGuard, type SheetRequest } from './sheet-owner.guard';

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

  beforeEach(() => {
    prisma = {
      sheet: {
        findUnique: jest.fn(),
      },
    };
    guard = new SheetOwnerGuard(prisma as unknown as PrismaService);
  });

  it('throws NotFoundException when sheet does not exist', async () => {
    prisma.sheet.findUnique.mockResolvedValue(null);
    const req: Partial<SheetRequest> = {
      user: { userId: 'user-1', email: 'a@b.com' },
      params: { id: 'sheet-1' },
    };

    await expect(guard.canActivate(createContext(req))).rejects.toThrow(
      NotFoundException,
    );
  });

  it('throws ForbiddenException when user does not own the sheet', async () => {
    prisma.sheet.findUnique.mockResolvedValue({
      id: 'sheet-1',
      userId: 'other-user',
    });
    const req: Partial<SheetRequest> = {
      user: { userId: 'user-1', email: 'a@b.com' },
      params: { id: 'sheet-1' },
    };

    await expect(guard.canActivate(createContext(req))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('attaches sheet to request and returns true for owner', async () => {
    const sheet = {
      id: 'sheet-1',
      userId: 'user-1',
      template: { id: 'tpl-1', name: 'D&D 5e', system: 'dnd5e', version: 1, structure: {} },
    };
    prisma.sheet.findUnique.mockResolvedValue(sheet);
    const req: Partial<SheetRequest> = {
      user: { userId: 'user-1', email: 'a@b.com' },
      params: { id: 'sheet-1' },
    };

    await expect(guard.canActivate(createContext(req))).resolves.toBe(true);
    expect(req.sheet).toBe(sheet);
  });
});
