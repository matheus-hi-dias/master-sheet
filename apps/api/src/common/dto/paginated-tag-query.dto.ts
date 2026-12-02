import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { TagFilterMode } from '@master-sheet/contracts';

export class PaginatedTagQueryDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @ApiPropertyOptional({
    description: 'Comma separated tags (e.g. fantasy,dnd)',
    maxLength: 700,
  })
  @IsOptional()
  @IsString()
  @MaxLength(700)
  tags?: string;

  @ApiPropertyOptional({ enum: ['and', 'or'], default: 'or' })
  @IsOptional()
  @IsIn(['and', 'or'])
  tagMode?: TagFilterMode;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
