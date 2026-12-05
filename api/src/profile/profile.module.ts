import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProfileController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';
import { Profile, ProfileSchema } from './schemas/profile.schema.js';
import { ExtractionModule } from '../extraction/extraction.module.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: Profile.name, schema: ProfileSchema }]), ExtractionModule],
  controllers: [ProfileController],
  providers: [ProfileService],
  exports: [ProfileService],
})
export class ProfileModule {}
