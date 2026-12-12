import { SheetsController } from './sheets.controller';
import type { SheetsService } from './sheets.service';
import type { SheetRequest } from './guards/sheet-owner.guard';

describe('SheetsController', () => {
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };
  let controller: SheetsController;

  beforeEach(() => {
    service = {
      create: jest.fn().mockResolvedValue({ id: 'sheet-1' }),
      findAll: jest.fn().mockResolvedValue({ data: [], meta: {} }),
      findOne: jest.fn().mockReturnValue({ id: 'sheet-1' }),
      update: jest.fn().mockResolvedValue({ id: 'sheet-1' }),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    controller = new SheetsController(service as unknown as SheetsService);
  });

  it('delegates create, findAll, findOne, update, and remove to SheetsService', async () => {
    const createDto = { templateId: 'tpl-1', character: 'Aragorn' };
    await controller.create('user-1', createDto);
    expect(service.create).toHaveBeenCalledWith('user-1', createDto);

    await controller.findAll('user-1', { page: 1, limit: 10 });
    expect(service.findAll).toHaveBeenCalledWith('user-1', {
      page: 1,
      limit: 10,
    });

    const req = { sheet: { id: 'sheet-1' } } as unknown as SheetRequest;
    expect(controller.findOne('sheet-1', req)).toEqual({ id: 'sheet-1' });
    expect(service.findOne).toHaveBeenCalledWith(req.sheet);

    await controller.update('sheet-1', req, { data: { hp: 30 } });
    expect(service.update).toHaveBeenCalledWith(req.sheet, {
      data: { hp: 30 },
    });

    await controller.remove('sheet-1');
    expect(service.remove).toHaveBeenCalledWith('sheet-1');
  });
});
