import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { aiClient } from '../services/AIClient';
import { JobStatus, UserRole, ApplicationStatus } from '@prisma/client';

const createJobSchema = z.object({
  title: z.string().min(2),
  description: z.string().min(10),
  requirements: z.record(z.unknown()).default({}),
  location: z.string().optional(),
  remoteType: z.enum(['remote', 'hybrid', 'onsite']).optional(),
  salaryMin: z.number().int().positive().optional(),
  salaryMax: z.number().int().positive().optional(),
  expiresAt: z.string().datetime().optional(),
  skills: z
    .array(
      z.object({
        name: z.string(),
        required: z.boolean().default(true),
        weight: z.number().min(0).max(5).default(1.0),
      })
    )
    .optional(),
});

const updateJobSchema = createJobSchema.partial().extend({
  status: z.nativeEnum(JobStatus).optional(),
});

const jobsRoutes: FastifyPluginAsync = async (fastify) => {
  const recruiterRoles = [UserRole.RECRUITER, UserRole.HIRING_MANAGER, UserRole.ADMIN];

  // POST /jobs/analyze-jd — proxy to AI service, no job created
  fastify.post('/analyze-jd', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const body = z.object({ jd_text: z.string().min(20) }).safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'jd_text must be at least 20 characters', code: 'VALIDATION_ERROR' });
    }
    const analysis = await aiClient.analyzeJobDescription(body.data.jd_text);
    return reply.send(analysis);
  });

  // POST /jobs — create job
  fastify.post('/', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const body = createJobSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: body.error.flatten() });
    }

    const { skills, ...jobData } = body.data;
    const { orgId, id: userId } = request.jwtUser;

    if (!orgId) {
      return reply.status(400).send({ error: 'User must belong to an organization', code: 'NO_ORG' });
    }

    const job = await prisma.$transaction(async (tx) => {
      const created = await tx.job.create({
        data: {
          title: jobData.title,
          description: jobData.description,
          requirements: (jobData.requirements ?? {}) as Prisma.InputJsonValue,
          location: jobData.location,
          remoteType: jobData.remoteType,
          salaryMin: jobData.salaryMin,
          salaryMax: jobData.salaryMax,
          orgId,
          createdById: userId,
          expiresAt: jobData.expiresAt ? new Date(jobData.expiresAt) : undefined,
        },
      });

      if (skills && skills.length > 0) {
        for (const skill of skills) {
          const skillRecord = await tx.skill.upsert({
            where: { name: skill.name },
            update: {},
            create: { name: skill.name },
          });
          await tx.jobSkill.create({
            data: {
              jobId: created.id,
              skillId: skillRecord.id,
              required: skill.required,
              weight: skill.weight,
            },
          });
        }
      }

      return tx.job.findUnique({
        where: { id: created.id },
        include: { jobSkills: { include: { skill: true } } },
      });
    });

    return reply.status(201).send(job);
  });

  // GET /jobs/public — all OPEN jobs across all orgs (for candidates)
  // Must be registered BEFORE GET /:id to avoid route conflict
  fastify.get('/public', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const query = z.object({
      search: z.string().optional(),
      page: z.string().default('1').transform(Number),
      limit: z.string().default('50').transform(Number),
    }).parse(request.query);

    const where = {
      status: JobStatus.OPEN,
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' as const } },
              { description: { contains: query.search, mode: 'insensitive' as const } },
              { location: { contains: query.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [jobs, total] = await Promise.all([
      prisma.job.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          jobSkills: { include: { skill: true } },
          org: { select: { name: true } },
          _count: { select: { applications: true } },
        },
      }),
      prisma.job.count({ where }),
    ]);

    return reply.send({ jobs, total, page: query.page, limit: query.limit });
  });

  // GET /jobs — recruiter sees only their org's jobs
  fastify.get('/', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { orgId, role } = request.jwtUser;
    // Candidates have no org — return empty gracefully
    if (!orgId || role === UserRole.CANDIDATE) {
      return reply.send({ jobs: [], total: 0, page: 1, limit: 20 });
    }

    const query = z
      .object({
        status: z.nativeEnum(JobStatus).optional(),
        search: z.string().optional(),
        page: z.string().default('1').transform(Number),
        limit: z.string().default('20').transform(Number),
      })
      .parse(request.query);

    const where = {
      orgId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' as const } },
              { description: { contains: query.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [jobs, total] = await Promise.all([
      prisma.job.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          jobSkills: { include: { skill: true } },
          _count: { select: { applications: true } },
        },
      }),
      prisma.job.count({ where }),
    ]);

    return reply.send({ jobs, total, page: query.page, limit: query.limit });
  });

  // GET /jobs/:id
  fastify.get('/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const job = await prisma.job.findUnique({
      where: { id },
      include: {
        jobSkills: { include: { skill: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
        _count: { select: { applications: true } },
      },
    });

    if (!job) {
      return reply.status(404).send({ error: 'Job not found', code: 'JOB_NOT_FOUND' });
    }

    return reply.send(job);
  });

  // PATCH /jobs/:id
  fastify.patch('/:id', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = updateJobSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: body.error.flatten() });
    }

    const { skills, ...updateData } = body.data;

    const job = await prisma.job.findUnique({ where: { id } });
    if (!job) {
      return reply.status(404).send({ error: 'Job not found', code: 'JOB_NOT_FOUND' });
    }

    if (job.orgId !== request.jwtUser.orgId) {
      return reply.status(403).send({ error: 'Forbidden', code: 'FORBIDDEN' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const updatedJob = await tx.job.update({
        where: { id },
        data: {
          ...(updateData.title && { title: updateData.title }),
          ...(updateData.description && { description: updateData.description }),
          ...(updateData.requirements && { requirements: updateData.requirements as Prisma.InputJsonValue }),
          ...(updateData.location !== undefined && { location: updateData.location }),
          ...(updateData.remoteType !== undefined && { remoteType: updateData.remoteType }),
          ...(updateData.salaryMin !== undefined && { salaryMin: updateData.salaryMin }),
          ...(updateData.salaryMax !== undefined && { salaryMax: updateData.salaryMax }),
          ...(updateData.status && { status: updateData.status }),
          ...(updateData.expiresAt && { expiresAt: new Date(updateData.expiresAt) }),
        },
      });

      if (skills) {
        await tx.jobSkill.deleteMany({ where: { jobId: id } });
        for (const skill of skills) {
          const skillRecord = await tx.skill.upsert({
            where: { name: skill.name },
            update: {},
            create: { name: skill.name },
          });
          await tx.jobSkill.create({
            data: { jobId: id, skillId: skillRecord.id, required: skill.required, weight: skill.weight },
          });
        }
      }

      return tx.job.findUnique({
        where: { id },
        include: { jobSkills: { include: { skill: true } } },
      });
    });

    return reply.send(updated);
  });

  // DELETE /jobs/:id (soft delete)
  fastify.delete('/:id', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const job = await prisma.job.findUnique({ where: { id } });
    if (!job) {
      return reply.status(404).send({ error: 'Job not found', code: 'JOB_NOT_FOUND' });
    }

    if (job.orgId !== request.jwtUser.orgId) {
      return reply.status(403).send({ error: 'Forbidden', code: 'FORBIDDEN' });
    }

    await prisma.job.update({ where: { id }, data: { status: JobStatus.CLOSED } });
    return reply.send({ message: 'Job closed successfully' });
  });

  // POST /jobs/:id/optimize
  fastify.post('/:id/optimize', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const job = await prisma.job.findUnique({ where: { id } });
    if (!job) {
      return reply.status(404).send({ error: 'Job not found', code: 'JOB_NOT_FOUND' });
    }

    if (job.orgId !== request.jwtUser.orgId) {
      return reply.status(403).send({ error: 'Forbidden', code: 'FORBIDDEN' });
    }

    const analysis = await aiClient.analyzeJobDescription(job.description) as {
      optimized_jd?: string;
      bias_score?: number;
      effectiveness_score?: number;
    };

    await prisma.job.update({
      where: { id },
      data: {
        optimizedDescription: analysis.optimized_jd,
        biasScore: analysis.bias_score,
        effectivenessScore: analysis.effectiveness_score,
      },
    });

    return reply.send(analysis);
  });

  // GET /jobs/:id/candidates
  fastify.get('/:id/candidates', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const query = z
      .object({
        page: z.string().default('1').transform(Number),
        limit: z.string().default('20').transform(Number),
        minScore: z.string().optional().transform((v) => (v ? Number(v) : undefined)),
        status: z.nativeEnum(ApplicationStatus).optional(),
      })
      .parse(request.query);

    const job = await prisma.job.findUnique({ where: { id } });
    if (!job) {
      return reply.status(404).send({ error: 'Job not found', code: 'JOB_NOT_FOUND' });
    }

    const where = {
      jobId: id,
      ...(query.status ? { status: query.status } : {}),
      ...(query.minScore !== undefined ? { matchScore: { gte: query.minScore } } : {}),
    };

    const [applications, total] = await Promise.all([
      prisma.application.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { matchScore: 'desc' },
        include: {
          candidate: {
            include: {
              user: { select: { id: true, fullName: true, email: true } },
              candidateSkills: { include: { skill: true } },
            },
          },
          evaluations: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
      prisma.application.count({ where }),
    ]);

    return reply.send({ applications, total, page: query.page, limit: query.limit });
  });

  // POST /jobs/:id/shortlist
  fastify.post('/:id/shortlist', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z.object({ candidateIds: z.array(z.string()) }).safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: body.error.flatten() });
    }

    const { candidateIds } = body.data;

    await prisma.application.updateMany({
      where: { jobId: id, candidateId: { in: candidateIds } },
      data: { status: ApplicationStatus.SHORTLISTED },
    });

    return reply.send({ message: `${candidateIds.length} candidates shortlisted` });
  });

  // GET /jobs/:id/bias-report
  fastify.get('/:id/bias-report', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const applications = await prisma.application.findMany({
      where: { jobId: id },
      select: {
        id: true,
        status: true,
        source: true,
        matchScore: true,
        appliedAt: true,
      },
    });

    const report = await aiClient.monitorBias(id, applications);
    return reply.send(report);
  });
};

export default jobsRoutes;
