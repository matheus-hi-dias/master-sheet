import {
  Allow,
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { TemplateStructure } from '@master-sheet/contracts';
import { IsTrimmedName } from '../../common/dto/trimmed-name.decorator';

export class CreateTemplateDto {
  @ApiProperty({ example: 'D&D 5e Character Sheet', maxLength: 120 })
  @IsTrimmedName(120)
  name!: string;

  @ApiPropertyOptional({
    example: 'Standard D&D 5e sheet layout',
    maxLength: 2000,
  })
  @IsString()
  @MaxLength(2000)
  @IsOptional()
  description?: string;

  @ApiProperty({
    description: 'Structured DSL describing tabs, sections and fields',
    type: Object,
  })
  @Allow()
  @IsDefined()
  @IsObject()
  structure!: TemplateStructure;

  @ApiPropertyOptional({ example: 'dnd5e', maxLength: 64 })
  @IsString()
  @MaxLength(64)
  @IsOptional()
  system?: string;

  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @IsInt()
  @Min(1)
  @IsOptional()
  version?: number;

  @ApiPropertyOptional({ default: false })
  @IsBoolean()
  @IsOptional()
  isPublic?: boolean;

  @ApiPropertyOptional({
    description: 'List of tags to associate with the template',
    example: ['d&d', 'fantasy'],
  })
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(32, { each: true })
  @IsOptional()
  tags?: string[];
}
