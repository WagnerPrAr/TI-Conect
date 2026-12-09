import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { onRealtimeEvent, type RealtimeEvent } from '../lib/eventBus.js';
import type { AuthUserPayload } from '../middleware/auth.js';

function canReceiveEvent(
  user: { id: number; role: string; sectorId: number | null; organizationId: number },
  event: RealtimeEvent
): boolean {
  if (event.organizationId !== user.organizationId) {
    return false;
  }

  if (user.role === 'ADMIN' || user.role === 'TECH') {
    return true;
  }

  if (user.role === 'SUPERVISOR') {
    if (event.type === 'alert:created') return true;
    return 'sectorId' in event && event.sectorId === user.sectorId;
  }

  // USER: apenas eventos dos próprios chamados
  return 'requesterId' in event && event.requesterId === user.id;
}

export async function eventRoutes(app: FastifyInstance) {
  const activeResponses = new Set<NodeJS.WritableStream & { end: () => void }>();

  app.addHook('onClose', async () => {
    for (const stream of activeResponses) {
      try {
        stream.end();
      } catch {
        // Ignore already-closed streams
      }
    }
    activeResponses.clear();
  });

  app.get('/events', async (request, reply) => {
    const authHeader = request.headers.authorization;
    const query = request.query as { token?: string };
    const rawToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : query.token?.trim();

    if (!rawToken) {
      return reply.status(401).send({ error: 'Token ausente.' });
    }

    let payload: AuthUserPayload;
    try {
      payload = await app.jwt.verify<AuthUserPayload>(rawToken);
    } catch {
      return reply.status(401).send({ error: 'Token inválido ou expirado.' });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, sectorId: true, organizationId: true, active: true },
    });

    if (!dbUser || !dbUser.active) {
      return reply.status(401).send({ error: 'Conta desativada ou sessão inválida.' });
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    activeResponses.add(reply.raw);
    reply.raw.write(`event: connected\ndata: ${JSON.stringify({ ok: true, userId: dbUser.id })}\n\n`);

    const unsubscribe = onRealtimeEvent((event) => {
      if (!canReceiveEvent(dbUser, event)) return;
      try {
        reply.raw.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
      } catch {
        // Stream closing
      }
    });

    const heartbeat = setInterval(() => {
      try {
        reply.raw.write(': ping\n\n');
      } catch {
        // Stream closing
      }
    }, 25_000);
    heartbeat.unref();

    const cleanup = () => {
      clearInterval(heartbeat);
      unsubscribe();
      activeResponses.delete(reply.raw);
    };

    request.raw.on('close', cleanup);
    reply.raw.on('close', cleanup);
  });
}
