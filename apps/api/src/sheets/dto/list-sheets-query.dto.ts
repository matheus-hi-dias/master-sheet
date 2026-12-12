import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { PaginatedTagQueryDto } from '../../common/dto/paginated-tag-query.dto';

export class ListSheetsQueryDto extends PaginatedTagQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  templateId?: string;
}
