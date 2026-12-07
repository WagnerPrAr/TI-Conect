import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { authRoutes } from './routes/auth.js';
import { ticketRoutes } from './routes/tickets.js';
import { equipmentRoutes } from './routes/equipments.js';
import { reportRoutes } from './routes/reports.js';

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: process.env.CORS_ORIGIN ?? true,
  credentials: true,
});

await app.register(jwt, {
  secret: process.env.JWT_SECRET ?? 'ti-conect-dev-secret',
});

app.get('/health', async () => ({
  status: 'ok',
  service: 'ti-conect-api',
  timestamp: new Date().toISOString(),
}));

await app.register(authRoutes);
await app.register(ticketRoutes);
await app.register(equipmentRoutes);
await app.register(reportRoutes);

const port = Number(process.env.PORT ?? 3333);
const host = '0.0.0.0';

app.listen({ port, host }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
