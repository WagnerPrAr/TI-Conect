import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { authRoutes } from './routes/auth.js';
import { ticketRoutes } from './routes/tickets.js';
import { equipmentRoutes } from './routes/equipments.js';
import { reportRoutes } from './routes/reports.js';
import { adminRoutes } from './routes/admin.js';
import { eventRoutes } from './routes/events.js';
import { knowledgeRoutes } from './routes/knowledge.js';

export interface BuildAppOptions {
  logger?: boolean;
  enableRateLimit?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}) {
  const app = Fastify({
    logger: options.logger ?? false,
  });

  await app.register(cors, {
    origin: process.env.CORS_ORIGIN ?? true,
    credentials: true,
  });

  await app.register(jwt, {
    secret: process.env.JWT_SECRET ?? 'ti-conect-dev-secret',
  });

  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    return payload;
  });

  app.get('/health', async () => ({
    status: 'ok',
    service: 'ti-conect-api',
    timestamp: new Date().toISOString(),
  }));

  await app.register(authRoutes, {
    enableRateLimit: options.enableRateLimit ?? process.env.NODE_ENV !== 'test',
  });
  await app.register(ticketRoutes);
  await app.register(equipmentRoutes);
  await app.register(reportRoutes);
  await app.register(adminRoutes);
  await app.register(eventRoutes);
  await app.register(knowledgeRoutes);

  return app;
}
