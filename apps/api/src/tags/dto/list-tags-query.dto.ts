import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import type { TagScope } from '@master-sheet/contracts';

export class ListTagsQueryDto {
  @ApiProperty({ enum: ['template', 'sheet'] })
  @IsIn(['template', 'sheet'])
  scope!: TagScope;

  @ApiPropertyOptional({ maxLength: 32 })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  search?: string;
}
