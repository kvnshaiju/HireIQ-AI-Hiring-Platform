import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { aiClient } from '../services/AIClient';
import { UserRole, ApplicationStatus } from '@prisma/client';

const analyticsRoutes: FastifyPluginAsync = async (fastify) => {
  const recruiterRoles = [UserRole.RECRUITER, UserRole.HIRING_MANAGER, UserRole.ADMIN];

  // GET /analytics/overview
  fastify.get('/overview', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const { orgId } = request.jwtUser;
    if (!orgId) {
      return reply.status(400).send({ error: 'No organization', code: 'NO_ORG' });
    }

    const [
      totalJobs,
      totalApplications,
      hiredApplications,
      offeredApplications,
      applicationsByStatus,
      recentApplications,
      topSources,
    ] = await Promise.all([
      prisma.job.count({ where: { orgId } }),
      prisma.application.count({ where: { job: { orgId } } }),
      prisma.application.count({ where: { job: { orgId }, status: ApplicationStatus.HIRED } }),
      prisma.application.count({ where: { job: { orgId }, status: ApplicationStatus.OFFER } }),
      prisma.application.groupBy({
        by: ['status'],
        where: { job: { orgId } },
        _count: { status: true },
      }),
      prisma.application.findMany({
        where: { job: { orgId } },
        orderBy: { appliedAt: 'desc' },
        take: 10,
        include: {
          job: { select: { title: true } },
          candidate: { include: { user: { select: { fullName: true } } } },
        },
      }),
      prisma.application.groupBy({
        by: ['source'],
        where: { job: { orgId } },
        _count: { source: true },
      }),
    ]);

    // Hiring funnel
    const statusCounts = Object.fromEntries(
      applicationsByStatus.map((s) => [s.status, s._count.status])
    );

    const hiringFunnelData = [
      { stage: 'Applied', count: statusCounts[ApplicationStatus.APPLIED] ?? 0 },
      { stage: 'Screened', count: statusCounts[ApplicationStatus.SCREENED] ?? 0 },
      { stage: 'Shortlisted', count: statusCounts[ApplicationStatus.SHORTLISTED] ?? 0 },
      { stage: 'Interviewing', count: statusCounts[ApplicationStatus.INTERVIEWING] ?? 0 },
      { stage: 'Offer', count: statusCounts[ApplicationStatus.OFFER] ?? 0 },
      { stage: 'Hired', count: statusCounts[ApplicationStatus.HIRED] ?? 0 },
    ];

    const offerAcceptanceRate =
      offeredApplications > 0
        ? Math.round((hiredApplications / offeredApplications) * 100)
        : 0;

    // Average match score
    const avgMatchResult = await prisma.application.aggregate({
      where: { job: { orgId }, matchScore: { not: null } },
      _avg: { matchScore: true },
    });

    return reply.send({
      totalJobs,
      totalApplications,
      avgMatchScore: Math.round((avgMatchResult._avg.matchScore ?? 0) * 100) / 100,
      offerAcceptanceRate,
      hiringFunnelData,
      topSources: topSources.map((s) => ({ source: s.source ?? 'unknown', count: s._count.source })),
      recentActivity: recentApplications,
    });
  });

  // GET /analytics/bias
  fastify.get('/bias', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const { orgId } = request.jwtUser;
    if (!orgId) {
      return reply.status(400).send({ error: 'No organization', code: 'NO_ORG' });
    }

    const jobs = await prisma.job.findMany({
      where: { orgId },
      select: { id: true, title: true },
    });

    const biasReports = await Promise.all(
      jobs.map(async (job) => {
        const applications = await prisma.application.findMany({
          where: { jobId: job.id },
          select: { id: true, status: true, source: true, matchScore: true },
        });

        const report = await aiClient.monitorBias(job.id, applications) as Record<string, unknown>;
        return { jobId: job.id, jobTitle: job.title, ...report };
      })
    );

    return reply.send({ biasReports });
  });

  // GET /analytics/predictions/:jobId
  fastify.get('/predictions/:jobId', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const { jobId } = request.params as { jobId: string };

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: { jobSkills: { include: { skill: true } } },
    });

    if (!job) {
      return reply.status(404).send({ error: 'Job not found', code: 'JOB_NOT_FOUND' });
    }

    if (job.orgId !== request.jwtUser.orgId) {
      return reply.status(403).send({ error: 'Forbidden', code: 'FORBIDDEN' });
    }

    const applications = await prisma.application.findMany({
      where: { jobId },
      include: {
        candidate: {
          include: {
            user: { select: { fullName: true } },
            candidateSkills: { include: { skill: true } },
          },
        },
        evaluations: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    const predictions = await Promise.all(
      applications.map(async (app) => {
        const prediction = await aiClient.predictSuccess(
          {
            candidateId: app.candidateId,
            skills: app.candidate.candidateSkills.map((cs) => cs.skill.name),
            experienceYears: app.candidate.experienceYears,
            matchScore: app.matchScore,
            evaluation: app.evaluations[0],
          },
          {
            jobId: job.id,
            title: job.title,
            requiredSkills: job.jobSkills.map((js) => js.skill.name),
          }
        );

        return {
          applicationId: app.id,
          candidateName: app.candidate.user.fullName,
          matchScore: app.matchScore,
          prediction,
        };
      })
    );

    return reply.send({ predictions });
  });

  // GET /analytics/applications-over-time
  fastify.get('/applications-over-time', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const { orgId } = request.jwtUser;
    if (!orgId) {
      return reply.status(400).send({ error: 'No organization', code: 'NO_ORG' });
    }

    const query = z
      .object({ days: z.string().default('90').transform(Number) })
      .parse(request.query);

    const since = new Date();
    since.setDate(since.getDate() - query.days);

    const applications = await prisma.application.findMany({
      where: { job: { orgId }, appliedAt: { gte: since } },
      select: { appliedAt: true },
      orderBy: { appliedAt: 'asc' },
    });

    // Group by date
    const byDate: Record<string, number> = {};
    for (const app of applications) {
      const date = app.appliedAt.toISOString().split('T')[0];
      byDate[date] = (byDate[date] ?? 0) + 1;
    }

    const data = Object.entries(byDate).map(([date, count]) => ({ date, count }));
    return reply.send({ data });
  });
};

export default analyticsRoutes;
