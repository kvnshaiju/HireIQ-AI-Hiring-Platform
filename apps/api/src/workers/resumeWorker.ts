import { Worker, Queue } from 'bullmq';
import { redis } from '../lib/redis';
import { prisma } from '../lib/prisma';
import { aiClient } from '../services/AIClient';
import { readResumeFile } from '../lib/s3';
import { ApplicationStatus } from '@prisma/client';
import { logger } from '../lib/logger';

export interface ResumeJobData {
  applicationId: string;
  resumeKey: string;
  jobId: string;
  candidateId: string;
  mimeType: string;
}

export const resumeQueue = new Queue<ResumeJobData>('resume-processing', {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: 100,
    removeOnFail: 50,
  },
});

export const resumeWorker = new Worker<ResumeJobData>(
  'resume-processing',
  async (job) => {
    const { applicationId, resumeKey, jobId, candidateId, mimeType } = job.data;

    logger.info('Processing resume', { applicationId, jobId });

    try {
      // Step 1: Read file from local disk
      const fileBuffer = readResumeFile(resumeKey);
      const fileBase64 = fileBuffer.toString('base64');

      // Step 2: Parse resume via AI service
      const parsedResume = await aiClient.processResume(fileBase64, mimeType) as {
        contact?: Record<string, unknown>;
        skills?: string[];
        total_years_experience?: number;
        embedding?: number[];
      };

      // Step 3: Update candidate with parsed data
      await prisma.candidate.update({
        where: { id: candidateId },
        data: {
          parsedResume: parsedResume as object,
          skills: (parsedResume.skills ?? []) as string[],
          experienceYears: parsedResume.total_years_experience ?? 0,
        },
      });

      // Step 4: Upsert skills to skill graph
      if (parsedResume.skills && parsedResume.skills.length > 0) {
        for (const skillName of parsedResume.skills) {
          const skill = await prisma.skill.upsert({
            where: { name: skillName },
            update: {},
            create: { name: skillName },
          });

          await prisma.candidateSkill.upsert({
            where: { candidateId_skillId: { candidateId, skillId: skill.id } },
            update: {},
            create: { candidateId, skillId: skill.id },
          });
        }
      }

      // Step 5: Upsert candidate vector to Pinecone
      if (parsedResume.embedding) {
        await aiClient.upsertCandidateVector(candidateId, parsedResume.embedding, {
          candidateId,
          skills: parsedResume.skills ?? [],
          experienceYears: parsedResume.total_years_experience ?? 0,
        });
      }

      // Step 6: Get job details for matching
      const jobRecord = await prisma.job.findUnique({
        where: { id: jobId },
        include: { jobSkills: { include: { skill: true } } },
      });

      if (!jobRecord) {
        throw new Error(`Job ${jobId} not found`);
      }

      // Step 7: Evaluate resume vs job
      const evaluation = await aiClient.evaluateResume(parsedResume, {
        title: jobRecord.title,
        description: jobRecord.description,
        requirements: jobRecord.requirements,
        skills: jobRecord.jobSkills.map((js) => ({
          name: js.skill.name,
          required: js.required,
          weight: js.weight,
        })),
      }) as {
        scores?: Record<string, number>;
        reasoning?: Record<string, string>;
        recommendation?: string;
        red_flags?: string[];
        overall_score?: number;
        confidence?: number;
      };

      // Step 8: Save AI evaluation
      await prisma.aIEvaluation.create({
        data: {
          applicationId,
          evalType: 'resume_screening',
          scores: (evaluation.scores ?? {}) as object,
          reasoning: (evaluation.reasoning ?? {}) as object,
          confidence: evaluation.confidence ?? null,
          modelVersion: 'gpt-4o',
          flags: (evaluation.red_flags ?? []) as unknown as object[],
          rawResponse: JSON.stringify(evaluation),
        },
      });

      // Step 9: Compute match score
      const requiredSkills = jobRecord.jobSkills.map((js) => ({
        name: js.skill.name,
        required: js.required,
        weight: js.weight,
      }));

      const matchResult = await aiClient.computeMatchScore(
        parsedResume.embedding ?? [],
        [], // job embedding would be pre-computed in production
        parsedResume.skills ?? [],
        requiredSkills
      ) as {
        overall_score?: number;
        semantic_score?: number;
        skill_coverage?: number;
        matched_skills?: string[];
        missing_skills?: string[];
      };

      const matchScore = matchResult.overall_score ?? evaluation.overall_score ?? 0;

      // Step 10: Update application with scores
      await prisma.application.update({
        where: { id: applicationId },
        data: {
          status: ApplicationStatus.SCREENED,
          matchScore,
          shortlistReason: evaluation.recommendation ?? null,
        },
      });

      // Step 11: Auto-rank within job
      const allApplications = await prisma.application.findMany({
        where: { jobId, matchScore: { not: null } },
        orderBy: { matchScore: 'desc' },
        select: { id: true },
      });

      await Promise.all(
        allApplications.map((app, index) =>
          prisma.application.update({
            where: { id: app.id },
            data: { rank: index + 1 },
          })
        )
      );

      logger.info('Resume processing complete', {
        applicationId,
        matchScore,
        status: 'SCREENED',
      });
    } catch (err) {
      logger.error('Resume processing failed', { applicationId, error: err });

      // Mark application with error flag
      await prisma.application.update({
        where: { id: applicationId },
        data: {
          rejectionReasonInternal: `Processing error: ${err instanceof Error ? err.message : 'Unknown error'}`,
        },
      });

      throw err; // Re-throw for BullMQ retry
    }
  },
  {
    connection: redis,
    concurrency: 5,
  }
);

resumeWorker.on('completed', (job) => {
  logger.info('Resume job completed', { jobId: job.id, applicationId: job.data.applicationId });
});

resumeWorker.on('failed', (job, err) => {
  logger.error('Resume job failed', {
    jobId: job?.id,
    applicationId: job?.data.applicationId,
    error: err.message,
    attemptsMade: job?.attemptsMade,
  });
});
