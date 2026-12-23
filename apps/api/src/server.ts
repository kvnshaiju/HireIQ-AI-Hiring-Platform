import 'dotenv/config'; // must be first — loads .env before config validation
import Fastify from 'fastify';
import fastifyCors from '@fastify/cors';
import fastifyMultipart from '@fastify/multipart';
import fastifyWebsocket from '@fastify/websocket';
import fastifyStatic from '@fastify/static';
import path from 'path';
import { config } from './config';
import { logger } from './lib/logger';
import { connectRedis } from './lib/redis';
import authPlugin from './plugins/auth';
import authRoutes from './routes/auth';
import jobsRoutes from './routes/jobs';
import applicationsRoutes from './routes/applications';
import interviewsRoutes from './routes/interviews';
import analyticsRoutes from './routes/analytics';
import candidatesRoutes from './routes/candidates';

const fastify = Fastify({
  logger: false, // Using Winston instead
  trustProxy: true,
});

async function buildServer() {
  // Plugins
  await fastify.register(fastifyCors, {
    origin: config.CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await fastify.register(fastifyMultipart, {
    limits: {
      fileSize: 10 * 1024 * 1024, // 10MB
      files: 1,
    },
  });

  await fastify.register(fastifyWebsocket);

  // Serve uploaded resumes as static files
  await fastify.register(fastifyStatic, {
    root: path.resolve(process.cwd(), 'uploads'),
    prefix: '/uploads/',
    decorateReply: false,
  });

  // Auth plugin (JWT + decorators)
  await fastify.register(authPlugin);

  // Request logging
  fastify.addHook('onRequest', (request, _reply, done) => {
    logger.debug(`→ ${request.method} ${request.url}`, {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
    done();
  });

  fastify.addHook('onResponse', (request, reply, done) => {
    logger.debug(`← ${request.method} ${request.url} ${reply.statusCode}`, {
      responseTime: reply.elapsedTime,
    });
    done();
  });

  // Health check
  fastify.get('/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  }));

  // Routes
  await fastify.register(authRoutes, { prefix: '/api/v1/auth' });
  await fastify.register(jobsRoutes, { prefix: '/api/v1/jobs' });
  await fastify.register(applicationsRoutes, { prefix: '/api/v1/applications' });
  await fastify.register(interviewsRoutes, { prefix: '/api/v1/interviews' });
  await fastify.register(analyticsRoutes, { prefix: '/api/v1/analytics' });
  await fastify.register(candidatesRoutes, { prefix: '/api/v1/candidates' });

  // Global error handler
  fastify.setErrorHandler((error, request, reply) => {
    logger.error('Unhandled error', {
      error: error.message,
      stack: error.stack,
      url: request.url,
      method: request.method,
    });

    const statusCode = error.statusCode ?? 500;
    reply.status(statusCode).send({
      error: statusCode === 500 ? 'Internal server error' : error.message,
      code: error.code ?? 'INTERNAL_ERROR',
    });
  });

  return fastify;
}

async function start() {
  try {
    // Connect to Redis (non-fatal for local dev)
    try {
      await connectRedis();
      logger.info('Redis connected');
    } catch (redisErr) {
      logger.warn('Redis connection failed — queues and caching will be unavailable', {
        error: redisErr instanceof Error ? redisErr.message : String(redisErr),
      });
    }

    const server = await buildServer();

    await server.listen({ port: config.PORT, host: '0.0.0.0' });
    logger.info(`🚀 HireIQ API running on port ${config.PORT}`);
    logger.info(`Environment: ${config.NODE_ENV}`);

    // Graceful shutdown
    const shutdown = async (signal: string) => {
      logger.info(`Received ${signal}, shutting down gracefully...`);
      await server.close();
      logger.info('Server closed');
      process.exit(0);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    logger.error('Failed to start server', {
      error: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
    });
    console.error('FULL ERROR:', err);
    process.exit(1);
  }
}

start();
