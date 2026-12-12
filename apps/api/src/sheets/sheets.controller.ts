import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { GetCurrentUser } from '../auth/decorators/get-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateSheetDto } from './dto/create-sheet.dto';
import { ListSheetsQueryDto } from './dto/list-sheets-query.dto';
import { UpdateSheetDto } from './dto/update-sheet.dto';
import { SheetOwnerGuard, type SheetRequest } from './guards/sheet-owner.guard';
import { SheetsService } from './sheets.service';

@ApiTags('sheets')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('sheets')
export class SheetsController {
  constructor(private readonly sheetsService: SheetsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Instantiate a character sheet from a template' })
  create(
    @GetCurrentUser('userId') userId: string,
    @Body() createSheetDto: CreateSheetDto,
  ) {
    return this.sheetsService.create(userId, createSheetDto);
  }

  @Get()
  @ApiOperation({ summary: 'List sheets owned by the current user' })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'templateId', required: false, type: String })
  @ApiQuery({ name: 'tags', required: false, type: String })
  @ApiQuery({ name: 'tagMode', required: false, enum: ['and', 'or'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  findAll(
    @GetCurrentUser('userId') userId: string,
    @Query() query: ListSheetsQueryDto,
  ) {
    return this.sheetsService.findAll(userId, query);
  }

  @Get(':id')
  @UseGuards(SheetOwnerGuard)
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Retrieve a sheet with read-time computed fields' })
  findOne(@Param('id', ParseUUIDPipe) _id: string, @Req() req: SheetRequest) {
    void _id;
    return this.sheetsService.findOne(req.sheet!);
  }

  @Patch(':id')
  @UseGuards(SheetOwnerGuard)
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Partially update a sheet (JSONB merge)' })
  update(
    @Param('id', ParseUUIDPipe) _id: string,
    @Req() req: SheetRequest,
    @Body() updateSheetDto: UpdateSheetDto,
  ) {
    void _id;
    return this.sheetsService.update(req.sheet!, updateSheetDto);
  }

  @Delete(':id')
  @UseGuards(SheetOwnerGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an owned sheet' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.sheetsService.remove(id);
  }
}
