import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginatedTagQueryDto } from '../../common/dto/paginated-tag-query.dto';

export class ListTemplatesQueryDto extends PaginatedTagQueryDto {
  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @IsString()
  isPublic?: string;

  @ApiPropertyOptional({ maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  system?: string;

  @ApiPropertyOptional({ enum: ['public', 'mine'] })
  @IsOptional()
  @IsIn(['public', 'mine'])
  scope?: 'public' | 'mine';
}
