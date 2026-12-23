import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { UserRole } from '@prisma/client';
import { uploadResume } from '../lib/s3';

const candidatesRoutes: FastifyPluginAsync = async (fastify) => {

  // GET /candidates/me — candidate gets their own profile
  fastify.get('/me', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const candidate = await prisma.candidate.findUnique({
      where: { userId: request.jwtUser.id },
      include: {
        candidateSkills: { include: { skill: true } },
        user: { select: { fullName: true, email: true } },
      },
    });

    if (!candidate) {
      // Auto-create profile if missing
      const newCandidate = await prisma.candidate.create({
        data: { userId: request.jwtUser.id },
        include: {
          candidateSkills: { include: { skill: true } },
          user: { select: { fullName: true, email: true } },
        },
      });
      return reply.send(newCandidate);
    }

    return reply.send(candidate);
  });

  // POST /candidates/me/resume — candidate uploads their resume
  fastify.post('/me/resume', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const parts = request.parts();
    let fileBuffer: Buffer | undefined;
    let fileName = 'resume';
    let mimeType = 'application/pdf';

    for await (const part of parts) {
      if (part.type === 'file' && part.fieldname === 'resume') {
        fileName = part.filename ?? 'resume';
        mimeType = part.mimetype;
        const chunks: Buffer[] = [];
        for await (const chunk of part.file) chunks.push(chunk);
        fileBuffer = Buffer.concat(chunks);
      }
    }

    if (!fileBuffer) {
      return reply.status(400).send({ error: 'Resume file is required', code: 'MISSING_FILE' });
    }

    let candidate = await prisma.candidate.findUnique({ where: { userId: request.jwtUser.id } });
    if (!candidate) {
      candidate = await prisma.candidate.create({ data: { userId: request.jwtUser.id } });
    }

    let resumeKey: string;
    try {
      resumeKey = await uploadResume(fileBuffer, fileName, mimeType);
    } catch (err: unknown) {
      return reply.status(400).send({
        error: err instanceof Error ? err.message : 'Upload failed',
        code: 'UPLOAD_FAILED',
      });
    }

    await prisma.candidate.update({
      where: { id: candidate.id },
      data: { resumeUrl: resumeKey },
    });

    return reply.send({ message: 'Resume uploaded successfully', resumeKey });
  });

  // POST /candidates/me/skills — candidate adds a skill
  fastify.post('/me/skills', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const body = z.object({ skill: z.string().min(1).max(100) }).safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid skill', code: 'VALIDATION_ERROR' });
    }

    let candidate = await prisma.candidate.findUnique({ where: { userId: request.jwtUser.id } });
    if (!candidate) {
      candidate = await prisma.candidate.create({ data: { userId: request.jwtUser.id } });
    }

    const skillRecord = await prisma.skill.upsert({
      where: { name: body.data.skill },
      update: {},
      create: { name: body.data.skill },
    });

    await prisma.candidateSkill.upsert({
      where: { candidateId_skillId: { candidateId: candidate.id, skillId: skillRecord.id } },
      update: {},
      create: { candidateId: candidate.id, skillId: skillRecord.id },
    });

    // Update skills JSON array
    const currentSkills = (candidate.skills as string[]) ?? [];
    if (!currentSkills.includes(body.data.skill)) {
      await prisma.candidate.update({
        where: { id: candidate.id },
        data: { skills: [...currentSkills, body.data.skill] },
      });
    }

    return reply.send({ message: 'Skill added', skill: body.data.skill });
  });

  // GET /applications/my — candidate gets their own applications
  // (registered here for convenience, could be in applications.ts)
  fastify.get('/applications/my', { preHandler: [fastify.authenticate] }, async (request, reply) => {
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

  // ─── Recruiter routes ─────────────────────────────────────────────────────

  const recruiterRoles = [UserRole.RECRUITER, UserRole.HIRING_MANAGER, UserRole.ADMIN];

  // GET /candidates — recruiter lists all candidates in their org's jobs
  fastify.get('/', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const query = z.object({
      search: z.string().optional(),
      page: z.string().default('1').transform(Number),
      limit: z.string().default('20').transform(Number),
    }).parse(request.query);

    const { orgId } = request.jwtUser;
    if (!orgId) {
      return reply.status(400).send({ error: 'No organization', code: 'NO_ORG' });
    }

    // Get candidates who applied to this org's jobs
    const applications = await prisma.application.findMany({
      where: { job: { orgId } },
      select: { candidateId: true },
      distinct: ['candidateId'],
    });

    const candidateIds = applications.map((a) => a.candidateId);

    const where = {
      id: { in: candidateIds },
      ...(query.search
        ? {
            user: {
              fullName: { contains: query.search, mode: 'insensitive' as const },
            },
          }
        : {}),
    };

    const [candidates, total] = await Promise.all([
      prisma.candidate.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          candidateSkills: { include: { skill: true } },
          applications: {
            where: { job: { orgId } },
            orderBy: { matchScore: 'desc' },
            take: 1,
            include: { job: { select: { title: true } } },
          },
        },
      }),
      prisma.candidate.count({ where }),
    ]);

    return reply.send({ candidates, total, page: query.page, limit: query.limit });
  });
};

export default candidatesRoutes;
