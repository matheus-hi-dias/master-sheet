import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { GetCurrentUser } from '../auth/decorators/get-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ListTagsQueryDto } from './dto/list-tags-query.dto';
import { TagsService } from './tags.service';

@ApiTags('tags')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tags')
export class TagsController {
  constructor(private readonly tagsService: TagsService) {}

  @Get()
  @ApiOperation({ summary: 'List scoped tags for autocomplete' })
  @ApiQuery({ name: 'scope', required: true, enum: ['template', 'sheet'] })
  @ApiQuery({ name: 'search', required: false, type: String })
  findAll(
    @GetCurrentUser('userId') userId: string,
    @Query() query: ListTagsQueryDto,
  ) {
    return this.tagsService.findByScope(userId, query);
  }
}
