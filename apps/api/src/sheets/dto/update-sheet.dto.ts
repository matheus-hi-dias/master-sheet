import { PartialType, PickType } from '@nestjs/swagger';
import { CreateSheetDto } from './create-sheet.dto';

export class UpdateSheetDto extends PartialType(
  PickType(CreateSheetDto, ['character', 'data'] as const),
) {}
