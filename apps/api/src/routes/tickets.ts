import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { authenticate, type AuthUserPayload } from '../middleware/auth.js';

const URGENCY_WEIGHT: Record<string, number> = {
  CRITICAL: 5,
  HIGH: 4,
  MEDIUM: 3,
  LOW: 2,
  NONE: 1,
};

export async function ticketRoutes(app: FastifyInstance) {
  app.get('/tickets', { preHandler: [authenticate] }, async (request) => {
    const user = request.user as AuthUserPayload;

    const where =
      user.role === 'USER'
        ? { requesterId: user.sub }
        : user.role === 'SUPERVISOR' && user.sectorId
          ? { sectorId: user.sectorId }
          : {};

    const tickets = await prisma.ticket.findMany({
      where,
      include: {
        sector: true,
        equipment: true,
        requester: { select: { id: true, name: true, shift: true } },
        technician: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return tickets.sort(
      (a, b) => (URGENCY_WEIGHT[b.urgency] ?? 0) - (URGENCY_WEIGHT[a.urgency] ?? 0)
    );
  });

  app.get('/equipments', { preHandler: [authenticate] }, async () => {
    return prisma.equipment.findMany({
      include: { sector: true },
      orderBy: { assetCode: 'asc' },
    });
  });
}
