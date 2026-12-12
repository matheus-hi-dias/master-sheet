import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateSheetDto } from './create-sheet.dto';

export class UpdateSheetDto extends PartialType(
  OmitType(CreateSheetDto, ['templateId'] as const),
) {}
