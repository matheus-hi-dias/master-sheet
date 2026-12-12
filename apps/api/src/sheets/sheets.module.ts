import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { SheetOwnerGuard } from './guards/sheet-owner.guard';
import { SheetsController } from './sheets.controller';
import { SheetsService } from './sheets.service';

@Module({
  imports: [PrismaModule],
  controllers: [SheetsController],
  providers: [SheetsService, SheetOwnerGuard],
})
export class SheetsModule {}
