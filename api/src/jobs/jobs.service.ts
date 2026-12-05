import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter, SortOrder, Types } from 'mongoose';
import { createHash } from 'node:crypto';
import { ExtractionService, type ImageMediaType } from '../extraction/extraction.service.js';
import type { ExtractedJob } from '../extraction/extraction.schema.js';
import { ProfileService } from '../profile/profile.service.js';
import { scoreJob } from '../scoring/score-job.js';
import { AnalyzeJobDto } from './dto/analyze-job.dto.js';
import { QueryJobsDto } from './dto/query-jobs.dto.js';
import { UpdateJobDto } from './dto/update-job.dto.js';
import { JobSource, JobStatus } from './job.enums.js';
import { Job } from './schemas/job.schema.js';

@Injectable()
export class JobsService {
  constructor(
    @InjectModel(Job.name) private readonly jobModel: Model<Job>,
    private readonly extraction: ExtractionService,
    private readonly profile: ProfileService,
  ) {}

  static hashContent(text: string): string {
    const normalized = text.trim().toLowerCase().replace(/\s+/g, ' ');
    return createHash('sha256').update(normalized).digest('hex');
  }

  async analyze(userId: string, dto: AnalyzeJobDto) {
    const owner = new Types.ObjectId(userId);
    const contentHash = JobsService.hashContent(dto.text);

    // Duplicate check BEFORE calling Claude (duplicates shouldn't cost money)
    if (await this.jobModel.exists({ userId: owner, contentHash })) {
      throw new ConflictException('This job post is already saved');
    }

    const extracted = await this.extraction.extractFromText(dto.text);
    return this.scoreAndSave(userId, extracted, dto.text, contentHash, JobSource.PASTE, dto.url);
  }

  async analyzeImage(userId: string, file: Express.Multer.File, url?: string) {
    // No duplicate check before Claude here: we only know the text after reading the image
    const { postText, ...extracted } = await this.extraction.extractFromImage(
      file.buffer,
      file.mimetype as ImageMediaType, // the controller already checked the type
    );
    if (!postText.trim()) {
      throw new UnprocessableEntityException('No job post found in this image');
    }

    const contentHash = JobsService.hashContent(postText);
    if (await this.jobModel.exists({ userId: new Types.ObjectId(userId), contentHash })) {
      throw new ConflictException('This job post is already saved');
    }
    return this.scoreAndSave(userId, extracted, postText, contentHash, JobSource.SCREENSHOT, url);
  }

  private async scoreAndSave(
    userId: string,
    extracted: ExtractedJob,
    rawText: string,
    contentHash: string,
    source: JobSource,
    url?: string,
  ) {
    const profile = await this.profile.get(userId);
    const result = scoreJob(extracted, profile);

    try {
      return await this.jobModel.create({
        ...extracted,
        ...result,
        userId: new Types.ObjectId(userId),
        rawText,
        url: url ?? null,
        source,
        contentHash,
      });
    } catch (err) {
      // Two identical requests at the same time can both pass the exists() check
      if ((err as { code?: number }).code === 11000) {
        throw new ConflictException('This job post is already saved');
      }
      throw err;
    }
  }

  async rescoreAll(userId: string) {
    const profile = await this.profile.get(userId);
    const jobs = await this.jobModel.find({ userId: new Types.ObjectId(userId) }).lean();

    await this.jobModel.bulkWrite(
      jobs.map((job) => ({
        updateOne: {
          filter: { _id: job._id },
          update: { $set: scoreJob(job, profile) },
        },
      })),
    );
    return { rescored: jobs.length };
  }

  async findAll(userId: string, query: QueryJobsDto) {
    const filter: QueryFilter<Job> = { userId: new Types.ObjectId(userId) };
    if (query.status) filter.status = query.status;
    if (query.workSetup) filter.workSetup = query.workSetup;
    if (query.minScore !== undefined) filter.score = { $gte: query.minScore };

    // _id last = tie-breaker: without a unique last key, equal scores can shuffle between pages
    const sort: Record<string, SortOrder> =
      query.sort === 'newest' ? { createdAt: -1, _id: -1 } : { score: -1, createdAt: -1, _id: -1 };

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [items, total] = await Promise.all([
      this.jobModel.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
      this.jobModel.countDocuments(filter),
    ]);
    return { items, total, page, limit };
  }

  // Someone else's job → 404, not 403: don't reveal that the id exists
  async findOne(userId: string, id: string) {
    const job = await this.jobModel.findOne({ _id: id, userId: new Types.ObjectId(userId) }).lean();
    if (!job) throw new NotFoundException('Job not found');
    return job;
  }

  async update(userId: string, id: string, dto: UpdateJobDto) {
    const changes: Partial<Job> = { ...dto };
    if (dto.status === JobStatus.APPLIED) changes.appliedAt = new Date();

    const job = await this.jobModel
      .findOneAndUpdate({ _id: id, userId: new Types.ObjectId(userId) }, changes, { returnDocument: 'after' })
      .lean();
    if (!job) throw new NotFoundException('Job not found');
    return job;
  }

  async remove(userId: string, id: string) {
    const job = await this.jobModel.findOneAndDelete({ _id: id, userId: new Types.ObjectId(userId) });
    if (!job) throw new NotFoundException('Job not found');
  }
}