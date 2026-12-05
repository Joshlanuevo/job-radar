import {
  BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query,
  UnsupportedMediaTypeException, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { AnalyzeImageDto } from './dto/analyze-image.dto.js';
import { AnalyzeJobDto } from './dto/analyze-job.dto.js';
import { QueryJobsDto } from './dto/query-jobs.dto.js';
import { UpdateJobDto } from './dto/update-job.dto.js';
import { JobsService } from './jobs.service.js';

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_IMAGE_BYTES = 3.5 * 1024 * 1024; // Claude's limit is 5 MB per image; this stays safely under it

@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Post('analyze')
  analyze(@CurrentUser() userId: string, @Body() dto: AnalyzeJobDto) {
    return this.jobsService.analyze(userId, dto);
  }

  @Post('analyze-image')
  @UseInterceptors(
    FileInterceptor('image', {
      limits: { fileSize: MAX_IMAGE_BYTES }, // too big → Nest returns 413
      fileFilter: (_req, file, cb) => {
        if (IMAGE_TYPES.includes(file.mimetype)) cb(null, true);
        else cb(new UnsupportedMediaTypeException('Use a PNG, JPEG or WebP image'), false);
      },
    }),
  )
  analyzeImage(
    @CurrentUser() userId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: AnalyzeImageDto,
  ) {
    if (!file) throw new BadRequestException('image file is required');
    return this.jobsService.analyzeImage(userId, file, dto.url);
  }

  @Post('rescore')
  rescore(@CurrentUser() userId: string) {
    return this.jobsService.rescoreAll(userId);
  }

  @Get()
  findAll(@CurrentUser() userId: string, @Query() query: QueryJobsDto) {
    return this.jobsService.findAll(userId, query);
  }

  @Get(':id')
  findOne(@CurrentUser() userId: string, @Param('id', ParseObjectIdPipe) id: string) {
    return this.jobsService.findOne(userId, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() userId: string,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateJobDto,
  ) {
    return this.jobsService.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() userId: string, @Param('id', ParseObjectIdPipe) id: string) {
    return this.jobsService.remove(userId, id);
  }
}