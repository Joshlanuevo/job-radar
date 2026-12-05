import {
  BadRequestException, Body, Controller, Get, Post, Put,
  UnsupportedMediaTypeException, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ExtractionService } from '../extraction/extraction.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { ProfileService } from './profile.service.js';

const MAX_RESUME_BYTES = 5 * 1024 * 1024;

@Controller('profile')
export class ProfileController {
  constructor(
    private readonly profileService: ProfileService,
    private readonly extraction: ExtractionService,
  ) {}

  @Get()
  get(@CurrentUser() userId: string) {
    return this.profileService.get(userId);
  }

  @Put()
  update(@CurrentUser() userId: string, @Body() dto: UpdateProfileDto) {
    return this.profileService.update(userId, dto);
  }

  // Returns suggestions only; nothing is saved until the user clicks Save (PUT /profile)
  @Post('resume')
  @UseInterceptors(
    FileInterceptor('resume', {
      limits: { fileSize: MAX_RESUME_BYTES },
      fileFilter: (_req, file, cb) => {
        if (file.mimetype === 'application/pdf') cb(null, true);
        else cb(new UnsupportedMediaTypeException('Upload your resume as a PDF'), false);
      },
    }),
  )
  extractResume(@UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('resume file is required');
    return this.extraction.extractFromResume(file.buffer);
  }
}