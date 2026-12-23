import fp from 'fastify-plugin';
import fastifyJwt from '@fastify/jwt';
import { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import { config } from '../config';
import { UserRole } from '@prisma/client';

export interface JwtPayload {
  id: string;
  email: string;
  role: UserRole;
  orgId: string | null;
}

// Extend FastifyRequest so request.jwtUser is typed
declare module 'fastify' {
  interface FastifyRequest {
    jwtUser: JwtPayload;
  }
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    authorize: (roles: UserRole[]) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

const authPlugin: FastifyPluginAsync = async (fastify) => {
  await fastify.register(fastifyJwt, {
    secret: config.JWT_SECRET,
    sign: { expiresIn: '7d' },
  });

  fastify.decorate(
    'authenticate',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        await request.jwtVerify();
        // Cast the generic jwt user to our typed payload
        request.jwtUser = request.user as unknown as JwtPayload;
      } catch {
        reply.status(401).send({ error: 'Unauthorized', code: 'INVALID_TOKEN' });
      }
    }
  );

  fastify.decorate(
    'authorize',
    (roles: UserRole[]) =>
      async (request: FastifyRequest, reply: FastifyReply) => {
        try {
          await request.jwtVerify();
          request.jwtUser = request.user as unknown as JwtPayload;
          if (!roles.includes(request.jwtUser.role)) {
            reply.status(403).send({
              error: 'Forbidden',
              code: 'INSUFFICIENT_PERMISSIONS',
              details: `Required roles: ${roles.join(', ')}`,
            });
          }
        } catch {
          reply.status(401).send({ error: 'Unauthorized', code: 'INVALID_TOKEN' });
        }
      }
  );
};

export default fp(authPlugin, { name: 'auth' });
