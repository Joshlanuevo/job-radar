import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { BadGatewayException, Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { ExtractedJobFromImageSchema, ExtractedJobSchema, ResumeFactsSchema } from './extraction.schema.js';

export type ImageMediaType = 'image/png' | 'image/jpeg' | 'image/webp';

const SYSTEM_PROMPT = `You extract facts from job posts (LinkedIn, JobStreet, Facebook groups).
Posts may be messy or in Taglish.

Rules:
- Only use facts stated in the post. If something isn't stated, return null (or [] for lists). Never guess.
- Salary: plain numbers ("80k" = 80000). Keep the post's period (usually monthly). Currency as ISO code (PHP, USD) if stated or obvious from "₱"/"php".
- workSetup: "WFH"/"remote" = remote; mixed office days = hybrid; office only = onsite.
- shift: "night", "graveyard", "US hours"/"US shift" = night; stated day hours = day; otherwise unknown.
- Skills: short canonical names ("React", "Node.js", "AWS"). requiredSkills = must-haves; niceToHave = "plus"/"preferred".`;

const RESUME_PROMPT = `You read resumes and list facts for a job-matching profile.

Rules:
- skills: technical skills the person lists or clearly used (languages, frameworks, cloud, databases, tools). Short canonical names ("React", "Node.js", "AWS", "PostgreSQL"). No soft skills.
- yearsExperience: total professional software experience in whole years, from work history dates. Exclude internships and school projects. Round down. 0 if unclear.`;

@Injectable()
export class ExtractionService {
  private readonly logger = new Logger(ExtractionService.name);
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(config: ConfigService) {
    this.client = new Anthropic({ apiKey: config.getOrThrow<string>('ANTHROPIC_API_KEY') });
    this.model = config.getOrThrow<string>('CLAUDE_MODEL');
  }

  extractFromText(text: string) {
    return this.run(ExtractedJobSchema, `<job_post>\n${text}\n</job_post>`);
  }

  extractFromImage(image: Buffer, mediaType: ImageMediaType) {
    return this.run(ExtractedJobFromImageSchema, [
      {
        type: 'image',
        source: { type: 'base64', media_type: mediaType, data: image.toString('base64') },
      },
      {
        type: 'text',
        text: 'This screenshot shows a job post. Transcribe the post into postText, then extract the job facts.',
      },
    ]);
  }

  async extractFromResume(pdf: Buffer) {
    const facts = await this.run(
      ResumeFactsSchema,
      [
        {
          type: 'document',
          source: { type: 'base64', media_type: 'application/pdf', data: pdf.toString('base64') },
        },
        { type: 'text', text: 'Extract the profile facts from this resume.' },
      ],
      RESUME_PROMPT,
    );
    return { ...facts, yearsExperience: Math.max(0, Math.floor(facts.yearsExperience)) };
  }

  private async run<T extends z.ZodType>(
    schema: T,
    content: Anthropic.MessageParam['content'],
    system: string = SYSTEM_PROMPT,
  ): Promise<z.infer<T>> {
    let response;
    try {
      response = await this.client.messages.parse({
        model: this.model,
        max_tokens: 4000,
        system: system,
        output_config: { effort: 'low', format: zodOutputFormat(schema) },
        messages: [{ role: 'user', content }],
      });
    } catch (err) {
      if (err instanceof Anthropic.APIError) {
        this.logger.error(`Claude API error ${err.status}: ${err.message}`);
        throw new BadGatewayException('AI service failed, try again');
      }
      throw err;
    }

    this.logger.log(
      `extracted with ${this.model}: ${response.usage.input_tokens} in / ${response.usage.output_tokens} out`,
    );

    if (response.stop_reason === 'refusal') {
      throw new UnprocessableEntityException('AI declined to process this post');
    }
    if (!response.parsed_output) {
      throw new UnprocessableEntityException('Could not extract job details');
    }
    return response.parsed_output;
  }
}
