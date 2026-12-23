import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { uploadResume, getPresignedDownloadUrl } from '../lib/s3';
import { resumeQueue } from '../workers/resumeWorker';
import { ApplicationStatus, UserRole } from '@prisma/client';
import { logger } from '../lib/logger';

const applicationsRoutes: FastifyPluginAsync = async (fastify) => {
  const recruiterRoles = [UserRole.RECRUITER, UserRole.HIRING_MANAGER, UserRole.ADMIN];

  // GET /applications/my — candidate sees only their own applications
  fastify.get('/my', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const candidate = await prisma.candidate.findUnique({
      where: { userId: request.jwtUser.id },
    });

    if (!candidate) {
      return reply.send({ applications: [], total: 0 });
    }

    const [applications, total] = await Promise.all([
      prisma.application.findMany({
        where: { candidateId: candidate.id },
        orderBy: { appliedAt: 'desc' },
        include: {
          job: { select: { id: true, title: true, location: true, remoteType: true } },
          evaluations: { orderBy: { createdAt: 'desc' }, take: 1 },
          interviews: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
      prisma.application.count({ where: { candidateId: candidate.id } }),
    ]);

    return reply.send({ applications, total });
  });

  // POST /applications (multipart with resume file)
  fastify.post('/', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const parts = request.parts();
    let jobId: string | undefined;
    let fileBuffer: Buffer | undefined;
    let fileName = 'resume';
    let mimeType = 'application/pdf';

    for await (const part of parts) {
      if (part.type === 'field' && part.fieldname === 'jobId') {
        jobId = part.value as string;
      } else if (part.type === 'file' && part.fieldname === 'resume') {
        fileName = part.filename ?? 'resume';
        mimeType = part.mimetype;
        const chunks: Buffer[] = [];
        for await (const chunk of part.file) {
          chunks.push(chunk);
        }
        fileBuffer = Buffer.concat(chunks);
      }
    }

    if (!jobId) {
      return reply.status(400).send({ error: 'jobId is required', code: 'MISSING_JOB_ID' });
    }

    if (!fileBuffer) {
      return reply.status(400).send({ error: 'Resume file is required', code: 'MISSING_RESUME' });
    }

    const job = await prisma.job.findUnique({ where: { id: jobId } });
    if (!job || job.status !== 'OPEN') {
      return reply.status(404).send({ error: 'Job not found or not accepting applications', code: 'JOB_NOT_FOUND' });
    }

    // Get or create candidate profile
    let candidate = await prisma.candidate.findUnique({
      where: { userId: request.jwtUser.id },
    });

    if (!candidate) {
      candidate = await prisma.candidate.create({
        data: { userId: request.jwtUser.id },
      });
    }

    // Check for duplicate application
    const existing = await prisma.application.findUnique({
      where: { jobId_candidateId: { jobId, candidateId: candidate.id } },
    });

    if (existing) {
      return reply.status(409).send({ error: 'Already applied to this job', code: 'DUPLICATE_APPLICATION' });
    }

    // Upload resume to S3
    let resumeKey: string;
    try {
      resumeKey = await uploadResume(fileBuffer, fileName, mimeType);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Upload failed';
      return reply.status(400).send({ error: message, code: 'UPLOAD_FAILED' });
    }

    // Update candidate resume URL
    await prisma.candidate.update({
      where: { id: candidate.id },
      data: { resumeUrl: resumeKey },
    });

    // Create application
    const application = await prisma.application.create({
      data: {
        jobId,
        candidateId: candidate.id,
        status: ApplicationStatus.APPLIED,
        source: 'direct',
      },
    });

    // Enqueue async processing
    await resumeQueue.add(
      'process-resume',
      {
        applicationId: application.id,
        resumeKey,
        jobId,
        candidateId: candidate.id,
        mimeType,
      },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      }
    );

    logger.info('Application submitted, queued for processing', {
      applicationId: application.id,
      jobId,
      candidateId: candidate.id,
    });

    return reply.status(202).send({
      applicationId: application.id,
      message: 'Application received and being processed',
    });
  });

  // GET /applications/:id
  fastify.get('/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const application = await prisma.application.findUnique({
      where: { id },
      include: {
        job: { select: { id: true, title: true, orgId: true } },
        candidate: {
          include: {
            user: { select: { id: true, fullName: true, email: true } },
          },
        },
        evaluations: { orderBy: { createdAt: 'desc' } },
        interviews: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!application) {
      return reply.status(404).send({ error: 'Application not found', code: 'APPLICATION_NOT_FOUND' });
    }

    // Candidates can only see their own applications
    if (
      request.jwtUser.role === UserRole.CANDIDATE &&
      application.candidate.userId !== request.jwtUser.id
    ) {
      return reply.status(403).send({ error: 'Forbidden', code: 'FORBIDDEN' });
    }

    // Generate presigned URL for resume if exists
    let resumeDownloadUrl: string | null = null;
    if (application.candidate.resumeUrl) {
      try {
        resumeDownloadUrl = await getPresignedDownloadUrl(application.candidate.resumeUrl);
      } catch {
        // Non-fatal
      }
    }

    return reply.send({ ...application, resumeDownloadUrl });
  });

  // PATCH /applications/:id/status
  fastify.patch('/:id/status', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z.object({ status: z.nativeEnum(ApplicationStatus) }).safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: body.error.flatten() });
    }

    const application = await prisma.application.findUnique({
      where: { id },
      include: { job: true },
    });

    if (!application) {
      return reply.status(404).send({ error: 'Application not found', code: 'APPLICATION_NOT_FOUND' });
    }

    if (application.job.orgId !== request.jwtUser.orgId) {
      return reply.status(403).send({ error: 'Forbidden', code: 'FORBIDDEN' });
    }

    const updated = await prisma.application.update({
      where: { id },
      data: { status: body.data.status },
    });

    return reply.send(updated);
  });

  // GET /applications/:id/evaluation
  fastify.get('/:id/evaluation', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const application = await prisma.application.findUnique({
      where: { id },
      include: {
        evaluations: { orderBy: { createdAt: 'desc' } },
        job: { select: { orgId: true } },
        candidate: { select: { userId: true } },
      },
    });

    if (!application) {
      return reply.status(404).send({ error: 'Application not found', code: 'APPLICATION_NOT_FOUND' });
    }

    // Access control
    if (
      request.jwtUser.role === UserRole.CANDIDATE &&
      application.candidate.userId !== request.jwtUser.id
    ) {
      return reply.status(403).send({ error: 'Forbidden', code: 'FORBIDDEN' });
    }

    return reply.send({ evaluations: application.evaluations });
  });

  // POST /applications/:id/feedback
  fastify.post('/:id/feedback', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const application = await prisma.application.findUnique({
      where: { id },
      include: {
        job: { select: { title: true, orgId: true } },
        evaluations: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    if (!application) {
      return reply.status(404).send({ error: 'Application not found', code: 'APPLICATION_NOT_FOUND' });
    }

    if (application.job.orgId !== request.jwtUser.orgId) {
      return reply.status(403).send({ error: 'Forbidden', code: 'FORBIDDEN' });
    }

    // Import aiClient here to avoid circular deps
    const { aiClient } = await import('../services/AIClient');
    const evaluation = application.evaluations[0];
    const feedback = await aiClient.generateFeedback(application.job.title, evaluation);

    await prisma.application.update({
      where: { id },
      data: { candidateFeedback: feedback },
    });

    return reply.send({ feedback });
  });
};

export default applicationsRoutes;
