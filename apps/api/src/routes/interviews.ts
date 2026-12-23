import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { aiClient } from '../services/AIClient';
import { InterviewType, InterviewStatus, UserRole, ApplicationStatus } from '@prisma/client';
import { logger } from '../lib/logger';
import { sendEmail, interviewInviteEmail, interviewCompleteEmail } from '../lib/email';
import type { WebSocket } from 'ws';

const APP_URL = process.env.APP_URL ?? 'http://localhost:5173';

const interviewsRoutes: FastifyPluginAsync = async (fastify) => {
  const recruiterRoles = [UserRole.RECRUITER, UserRole.HIRING_MANAGER, UserRole.ADMIN];

  // ─── GET /interviews — list all interviews for org ────────────────────────
  fastify.get('/', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const query = z.object({
      status: z.nativeEnum(InterviewStatus).optional(),
      page: z.string().default('1').transform(Number),
      limit: z.string().default('20').transform(Number),
    }).parse(request.query);

    const { orgId } = request.jwtUser;
    if (!orgId) return reply.status(400).send({ error: 'No organization', code: 'NO_ORG' });

    const where = {
      application: { job: { orgId } },
      ...(query.status ? { status: query.status } : {}),
    };

    const [interviews, total] = await Promise.all([
      prisma.interview.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          application: {
            include: {
              job: { select: { id: true, title: true } },
              candidate: {
                include: { user: { select: { id: true, fullName: true, email: true } } },
              },
              evaluations: { orderBy: { createdAt: 'desc' }, take: 1 },
            },
          },
        },
      }),
      prisma.interview.count({ where }),
    ]);

    return reply.send({ interviews, total, page: query.page, limit: query.limit });
  });

  // ─── POST /interviews — schedule interview + send email ───────────────────
  fastify.post('/', { preHandler: [fastify.authorize(recruiterRoles)] }, async (request, reply) => {
    const body = z.object({
      applicationId: z.string(),
      type: z.nativeEnum(InterviewType),
      scheduledAt: z.string().datetime().optional(),
    }).safeParse(request.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: body.error.flatten() });
    }

    const { applicationId, type, scheduledAt } = body.data;

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        job: { select: { id: true, title: true, orgId: true } },
        candidate: {
          include: { user: { select: { id: true, fullName: true, email: true } } },
        },
      },
    });

    if (!application) {
      return reply.status(404).send({ error: 'Application not found', code: 'APPLICATION_NOT_FOUND' });
    }

    if (application.job.orgId !== request.jwtUser.orgId) {
      return reply.status(403).send({ error: 'Forbidden', code: 'FORBIDDEN' });
    }

    // Generate question bank via AI (non-blocking — don't fail if AI is down)
    let questions: unknown[] = [];
    try {
      const dimensions = ['technical_knowledge', 'problem_solving', 'communication', 'cultural_fit', 'leadership_potential'];
      questions = await aiClient.generateQuestions(
        application.job.title,
        dimensions,
        `${application.candidate.user.fullName}, applying for ${application.job.title}`
      );
    } catch (err) {
      logger.warn('Question generation failed, using empty bank', { error: err });
    }

    // Create interview record
    const interview = await prisma.interview.create({
      data: {
        applicationId,
        type,
        status: InterviewStatus.SCHEDULED,
        scheduledAt: scheduledAt ? new Date(scheduledAt) : undefined,
        transcript: [],
      },
    });

    // Update application status to INTERVIEWING
    await prisma.application.update({
      where: { id: applicationId },
      data: { status: ApplicationStatus.INTERVIEWING },
    });

    // Get recruiter info for email
    const recruiter = await prisma.user.findUnique({
      where: { id: request.jwtUser.id },
      select: { fullName: true },
    });

    const org = await prisma.organization.findUnique({
      where: { id: request.jwtUser.orgId! },
      select: { name: true },
    });

    // Build interview URL — candidate portal link
    const interviewUrl = `${APP_URL}/portal/interview/${interview.id}`;

    // Send email to candidate (async, non-blocking)
    const emailTemplate = interviewInviteEmail({
      candidateName: application.candidate.user.fullName,
      jobTitle: application.job.title,
      companyName: org?.name ?? 'the company',
      interviewUrl,
      scheduledAt: scheduledAt,
      recruiterName: recruiter?.fullName ?? 'The Recruiter',
    });

    sendEmail({
      to: application.candidate.user.email,
      subject: emailTemplate.subject,
      html: emailTemplate.html,
    }).catch((err) => logger.error('Interview invite email failed', { error: err }));

    logger.info('Interview scheduled + email sent', {
      interviewId: interview.id,
      candidateEmail: application.candidate.user.email,
      interviewUrl,
    });

    return reply.status(201).send({
      interview,
      questions,
      interviewUrl,
      emailSentTo: application.candidate.user.email,
    });
  });

  // ─── GET /interviews/:id ──────────────────────────────────────────────────
  fastify.get('/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const interview = await prisma.interview.findUnique({
      where: { id },
      include: {
        application: {
          include: {
            job: { select: { id: true, title: true, orgId: true } },
            candidate: { include: { user: { select: { id: true, fullName: true, email: true } } } },
          },
        },
        evaluations: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!interview) {
      return reply.status(404).send({ error: 'Interview not found', code: 'INTERVIEW_NOT_FOUND' });
    }

    return reply.send(interview);
  });

  // ─── GET /interviews/my — candidate sees their own interviews ─────────────
  fastify.get('/my', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const candidate = await prisma.candidate.findUnique({
      where: { userId: request.jwtUser.id },
    });

    if (!candidate) return reply.send({ interviews: [], total: 0 });

    const interviews = await prisma.interview.findMany({
      where: { application: { candidateId: candidate.id } },
      orderBy: { createdAt: 'desc' },
      include: {
        application: {
          include: { job: { select: { id: true, title: true } } },
        },
        evaluations: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    return reply.send({ interviews, total: interviews.length });
  });

  // ─── WebSocket: /interviews/:id/stream ───────────────────────────────────
  fastify.get(
    '/:id/stream',
    { websocket: true },
    async (socket: WebSocket, request) => {
      const { id } = request.params as { id: string };
      const ws = socket;

      // Verify JWT from query param
      let userId: string;
      try {
        const token = (request.query as Record<string, string>).token;
        if (!token) throw new Error('No token');
        const payload = fastify.jwt.verify(token) as { id: string };
        userId = payload.id;
      } catch {
        ws.send(JSON.stringify({ type: 'error', message: 'Unauthorized' }));
        ws.close(1008, 'Unauthorized');
        return;
      }

      const interview = await prisma.interview.findUnique({
        where: { id },
        include: {
          application: {
            include: {
              job: { select: { title: true } },
              candidate: { include: { user: { select: { id: true, fullName: true, email: true } } } },
            },
          },
        },
      });

      if (!interview) {
        ws.send(JSON.stringify({ type: 'error', message: 'Interview not found' }));
        ws.close(1008, 'Not found');
        return;
      }

      // Update status to IN_PROGRESS
      await prisma.interview.update({
        where: { id },
        data: { status: InterviewStatus.IN_PROGRESS },
      });

      const transcript: Array<{ role: string; content: string; timestamp: string }> = [];
      const startTime = Date.now();

      // Send welcome message
      const welcomeMsg = `Hello ${interview.application.candidate.user.fullName}! I'm your AI interviewer for the ${interview.application.job.title} position. I'll be asking you a series of questions to learn more about your experience and skills. Let's get started! Could you begin by telling me a bit about yourself and your background?`;

      ws.send(JSON.stringify({ type: 'interviewer_chunk', content: welcomeMsg }));
      ws.send(JSON.stringify({ type: 'interviewer_done' }));
      transcript.push({ role: 'assistant', content: welcomeMsg, timestamp: new Date().toISOString() });

      ws.on('message', async (rawMsg: Buffer) => {
        try {
          const msg = JSON.parse(rawMsg.toString()) as { type: string; content?: string };

          if (msg.type === 'candidate_message' && msg.content) {
            transcript.push({ role: 'user', content: msg.content, timestamp: new Date().toISOString() });

            const context = {
              job_title: interview.application.job.title,
              candidate_name: interview.application.candidate.user.fullName,
              questions_asked: transcript.filter((t) => t.role === 'assistant').length,
            };

            // Stream AI response
            try {
              const axios = (await import('axios')).default;
              const { data } = await axios.post(
                `${process.env.AI_SERVICE_URL ?? 'http://localhost:8001'}/interview/turn`,
                { transcript, context },
                { responseType: 'stream', timeout: 60000 }
              );

              let fullResponse = '';
              data.on('data', (chunk: Buffer) => {
                const text = chunk.toString();
                const lines = text.split('\n').filter((l: string) => l.startsWith('data: '));
                for (const line of lines) {
                  const content = line.replace('data: ', '').trim();
                  if (content && content !== '[DONE]' && !content.startsWith('[ERROR]')) {
                    fullResponse += content;
                    ws.send(JSON.stringify({ type: 'interviewer_chunk', content }));
                  }
                }
              });

              data.on('end', () => {
                ws.send(JSON.stringify({ type: 'interviewer_done' }));
                if (fullResponse) {
                  transcript.push({ role: 'assistant', content: fullResponse, timestamp: new Date().toISOString() });
                }
              });

              data.on('error', () => {
                ws.send(JSON.stringify({ type: 'error', message: 'Stream error' }));
              });
            } catch (err) {
              logger.error('AI turn error', { error: err });
              // Fallback response if AI is down
              const fallback = "Thank you for sharing that. Could you tell me more about a specific challenge you've faced in your work and how you resolved it?";
              ws.send(JSON.stringify({ type: 'interviewer_chunk', content: fallback }));
              ws.send(JSON.stringify({ type: 'interviewer_done' }));
              transcript.push({ role: 'assistant', content: fallback, timestamp: new Date().toISOString() });
            }

          } else if (msg.type === 'end_interview') {
            const durationSecs = Math.floor((Date.now() - startTime) / 1000);

            // Save transcript
            await prisma.interview.update({
              where: { id },
              data: {
                status: InterviewStatus.COMPLETED,
                completedAt: new Date(),
                durationSecs,
                transcript: transcript as unknown as object[],
              },
            });

            // Evaluate interview
            let evalRecord = null;
            try {
              const evaluation = await aiClient.evaluateInterview(transcript, interview.application.job.title) as Record<string, unknown>;

              evalRecord = await prisma.aIEvaluation.create({
                data: {
                  applicationId: interview.applicationId,
                  interviewId: id,
                  evalType: 'interview',
                  scores: (evaluation.dimension_scores ?? {}) as object,
                  reasoning: { summary: evaluation.summary, concerns: evaluation.concerns } as object,
                  confidence: typeof evaluation.overall_score === 'number' ? evaluation.overall_score / 100 : null,
                  modelVersion: 'gpt-4o',
                  flags: (evaluation.concerns ?? []) as unknown as object[],
                  rawResponse: JSON.stringify(evaluation),
                },
              });

              // Email recruiter that interview is done
              const recruiterUsers = await prisma.user.findMany({
                where: { orgId: interview.application.candidate.user ? undefined : undefined, role: { in: [UserRole.RECRUITER, UserRole.HIRING_MANAGER] } },
                select: { email: true, fullName: true },
                take: 1,
              });

              if (recruiterUsers.length > 0) {
                const reviewUrl = `${APP_URL}/jobs/${interview.application.job.title}`;
                const emailTemplate = interviewCompleteEmail({
                  recruiterName: recruiterUsers[0].fullName,
                  candidateName: interview.application.candidate.user.fullName,
                  jobTitle: interview.application.job.title,
                  reviewUrl,
                  overallScore: typeof evaluation.overall_score === 'number' ? evaluation.overall_score : undefined,
                  recommendation: evaluation.hire_recommendation as string | undefined,
                });

                sendEmail({
                  to: recruiterUsers[0].email,
                  subject: emailTemplate.subject,
                  html: emailTemplate.html,
                }).catch(() => {});
              }
            } catch (err) {
              logger.error('Interview evaluation failed', { error: err });
            }

            ws.send(JSON.stringify({
              type: 'interview_complete',
              evaluationId: evalRecord?.id ?? null,
            }));

            ws.close(1000, 'Interview complete');
          }
        } catch (err) {
          logger.error('WebSocket message error', { error: err });
          ws.send(JSON.stringify({ type: 'error', message: 'Invalid message format' }));
        }
      });

      ws.on('close', async () => {
        const current = await prisma.interview.findUnique({ where: { id } });
        if (current?.status === InterviewStatus.IN_PROGRESS) {
          await prisma.interview.update({
            where: { id },
            data: {
              status: InterviewStatus.COMPLETED,
              completedAt: new Date(),
              transcript: transcript as unknown as object[],
            },
          });
        }
      });
    }
  );
};

export default interviewsRoutes;
