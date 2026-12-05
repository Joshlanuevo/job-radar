import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { Profile } from './schemas/profile.schema.js';

@Injectable()
export class ProfileService {
  constructor(@InjectModel(Profile.name) private readonly profileModel: Model<Profile>) {}

  // Always returns the user's profile; creates a default one on first call
  async get(userId: string) {
    return this.profileModel
      .findOneAndUpdate(
        { userId: new Types.ObjectId(userId) },
        {},
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
      )
      .lean();
  }

  async update(userId: string, dto: UpdateProfileDto) {
    return this.profileModel
      .findOneAndUpdate(
        { userId: new Types.ObjectId(userId) },
        dto,
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
      )
      .lean();
  }
}