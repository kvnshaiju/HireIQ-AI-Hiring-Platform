import { FastifyPluginAsync } from 'fastify';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { sendEmail, verifyEmailTemplate, welcomeEmailTemplate, passwordResetTemplate } from '../lib/email';
import { UserRole } from '@prisma/client';

const APP_URL = process.env.APP_URL ?? 'http://localhost:5173';

function generateToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  fullName: z.string().min(2),
  role: z.nativeEnum(UserRole),
  orgName: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const authRoutes: FastifyPluginAsync = async (fastify) => {

  // ─── POST /auth/register ──────────────────────────────────────────────────
  fastify.post('/register', async (request, reply) => {
    const body = registerSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: body.error.flatten(),
      });
    }

    const { email, password, fullName, role, orgName } = body.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return reply.status(409).send({ error: 'Email already registered', code: 'EMAIL_EXISTS' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const verifyToken = generateToken();
    const verifyExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

    let orgId: string | undefined;
    if ((role === UserRole.RECRUITER || role === UserRole.HIRING_MANAGER || role === UserRole.ADMIN) && orgName) {
      const org = await prisma.organization.create({ data: { name: orgName } });
      orgId = org.id;
    }

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName,
        role,
        orgId,
        isEmailVerified: false,
        emailVerifyToken: verifyToken,
        emailVerifyExpiry: verifyExpiry,
      },
      select: {
        id: true, email: true, fullName: true, role: true,
        orgId: true, isEmailVerified: true, createdAt: true,
      },
    });

    // Create candidate profile
    if (role === UserRole.CANDIDATE) {
      await prisma.candidate.create({ data: { userId: user.id } });
    }

    // Send verification email
    const verifyUrl = `${APP_URL}/verify-email?token=${verifyToken}`;
    const emailTemplate = verifyEmailTemplate({ name: fullName, verifyUrl });
    sendEmail({ to: email, subject: emailTemplate.subject, html: emailTemplate.html })
      .catch(() => {});

    // Return token so user can use the app immediately (but show "verify email" banner)
    const token = fastify.jwt.sign({
      id: user.id, email: user.email, role: user.role, orgId: user.orgId,
    });

    return reply.status(201).send({
      token,
      user,
      message: `Account created! A verification email has been sent to ${email}`,
    });
  });

  // ─── POST /auth/login ─────────────────────────────────────────────────────
  fastify.post('/login', async (request, reply) => {
    const body = loginSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation failed', code: 'VALIDATION_ERROR', details: body.error.flatten(),
      });
    }

    const { email, password } = body.data;
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return reply.status(401).send({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' });
    }

    const token = fastify.jwt.sign({
      id: user.id, email: user.email, role: user.role, orgId: user.orgId,
    });

    const { passwordHash: _, emailVerifyToken: __, passwordResetToken: ___, ...safeUser } = user;
    return reply.send({ token, user: safeUser });
  });

  // ─── GET /auth/me ─────────────────────────────────────────────────────────
  fastify.get('/me', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const user = await prisma.user.findUnique({
      where: { id: request.jwtUser.id },
      select: {
        id: true, email: true, fullName: true, role: true,
        orgId: true, isEmailVerified: true, profile: true, createdAt: true,
        org: { select: { id: true, name: true, plan: true } },
      },
    });

    if (!user) return reply.status(404).send({ error: 'User not found', code: 'USER_NOT_FOUND' });
    return reply.send(user);
  });

  // ─── POST /auth/verify-email ──────────────────────────────────────────────
  fastify.post('/verify-email', async (request, reply) => {
    const body = z.object({ token: z.string().min(1) }).safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'Token is required', code: 'MISSING_TOKEN' });
    }

    const user = await prisma.user.findUnique({
      where: { emailVerifyToken: body.data.token },
    });

    if (!user) {
      return reply.status(400).send({ error: 'Invalid or expired verification link', code: 'INVALID_TOKEN' });
    }

    if (user.emailVerifyExpiry && user.emailVerifyExpiry < new Date()) {
      return reply.status(400).send({ error: 'Verification link has expired. Please request a new one.', code: 'TOKEN_EXPIRED' });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        isEmailVerified: true,
        emailVerifyToken: null,
        emailVerifyExpiry: null,
      },
    });

    // Send welcome email
    const loginUrl = `${APP_URL}/${user.role === 'CANDIDATE' ? 'portal' : 'dashboard'}`;
    const emailTemplate = welcomeEmailTemplate({ name: user.fullName, role: user.role, loginUrl });
    sendEmail({ to: user.email, subject: emailTemplate.subject, html: emailTemplate.html }).catch(() => {});

    return reply.send({ message: 'Email verified successfully! Welcome to HireIQ.' });
  });

  // ─── POST /auth/resend-verification ──────────────────────────────────────
  fastify.post('/resend-verification', async (request, reply) => {
    const body = z.object({ email: z.string().email() }).safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'Valid email required', code: 'VALIDATION_ERROR' });
    }

    const user = await prisma.user.findUnique({ where: { email: body.data.email } });

    // Always return success to prevent email enumeration
    if (!user || user.isEmailVerified) {
      return reply.send({ message: 'If that email exists and is unverified, a new link has been sent.' });
    }

    const verifyToken = generateToken();
    const verifyExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerifyToken: verifyToken, emailVerifyExpiry: verifyExpiry },
    });

    const verifyUrl = `${APP_URL}/verify-email?token=${verifyToken}`;
    const emailTemplate = verifyEmailTemplate({ name: user.fullName, verifyUrl });
    sendEmail({ to: user.email, subject: emailTemplate.subject, html: emailTemplate.html }).catch(() => {});

    return reply.send({ message: 'Verification email resent.' });
  });

  // ─── POST /auth/forgot-password ───────────────────────────────────────────
  fastify.post('/forgot-password', async (request, reply) => {
    const body = z.object({ email: z.string().email() }).safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'Valid email required', code: 'VALIDATION_ERROR' });
    }

    const user = await prisma.user.findUnique({ where: { email: body.data.email } });

    // Always return success to prevent email enumeration
    if (user) {
      const resetToken = generateToken();
      const resetExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await prisma.user.update({
        where: { id: user.id },
        data: { passwordResetToken: resetToken, passwordResetExpiry: resetExpiry },
      });

      const resetUrl = `${APP_URL}/reset-password?token=${resetToken}`;
      const emailTemplate = passwordResetTemplate({ name: user.fullName, resetUrl });
      sendEmail({ to: user.email, subject: emailTemplate.subject, html: emailTemplate.html }).catch(() => {});
    }

    return reply.send({
      message: 'If an account with that email exists, a password reset link has been sent.',
    });
  });

  // ─── POST /auth/reset-password ────────────────────────────────────────────
  fastify.post('/reset-password', async (request, reply) => {
    const body = z.object({
      token: z.string().min(1),
      password: z.string().min(8, 'Password must be at least 8 characters'),
    }).safeParse(request.body);

    if (!body.success) {
      return reply.status(400).send({
        error: 'Validation failed', code: 'VALIDATION_ERROR', details: body.error.flatten(),
      });
    }

    const user = await prisma.user.findUnique({
      where: { passwordResetToken: body.data.token },
    });

    if (!user) {
      return reply.status(400).send({ error: 'Invalid or expired reset link', code: 'INVALID_TOKEN' });
    }

    if (user.passwordResetExpiry && user.passwordResetExpiry < new Date()) {
      return reply.status(400).send({ error: 'Reset link has expired. Please request a new one.', code: 'TOKEN_EXPIRED' });
    }

    const passwordHash = await bcrypt.hash(body.data.password, 12);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordResetToken: null,
        passwordResetExpiry: null,
      },
    });

    return reply.send({ message: 'Password reset successfully. You can now log in.' });
  });
};

export default authRoutes;
