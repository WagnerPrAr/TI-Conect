import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireRoles } from '../middleware/auth.js';

const createEquipmentSchema = z.object({
  assetCode: z
    .string()
    .trim()
    .min(3, 'Informe um ID único (ex: CPU-015).')
    .max(30)
    .transform((v) => v.toUpperCase()),
  type: z.string().trim().min(2, 'Informe o tipo do equipamento.'),
  model: z.string().trim().min(2, 'Informe o modelo do equipamento.'),
  sectorId: z.coerce.number().int().positive('Selecione o setor.'),
});

const updateEquipmentSchema = z.object({
  status: z.enum(['ACTIVE', 'MAINTENANCE', 'RETIRED']).optional(),
  sectorId: z.coerce.number().int().positive().optional(),
  model: z.string().trim().min(2).optional(),
});

export async function equipmentRoutes(app: FastifyInstance) {
  app.get('/sectors', { preHandler: [authenticate] }, async () => {
    return prisma.sector.findMany({ orderBy: { name: 'asc' } });
  });

  app.get('/equipments', { preHandler: [authenticate] }, async (request) => {
    const query = request.query as { q?: string };
    const search = query.q?.trim().toLowerCase();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const equipments = await prisma.equipment.findMany({
      include: {
        sector: true,
        tickets: {
          where: { createdAt: { gte: thirtyDaysAgo } },
          select: { id: true },
        },
        _count: { select: { tickets: true } },
      },
      orderBy: { assetCode: 'asc' },
    });

    const formatted = equipments.map((eq) => ({
      id: eq.id,
      assetCode: eq.assetCode,
      type: eq.type,
      model: eq.model,
      status: eq.status,
      sectorId: eq.sectorId,
      sector: eq.sector,
      totalTickets: eq._count.tickets,
      ticketsLast30d: eq.tickets.length,
      needsPreventive: eq.tickets.length >= 5,
    }));

    if (!search) return formatted;

    return formatted.filter((eq) =>
      `${eq.assetCode} ${eq.type} ${eq.model} ${eq.sector.name}`.toLowerCase().includes(search)
    );
  });

  app.get('/equipments/:id/history', { preHandler: [authenticate] }, async (request, reply) => {
    const params = request.params as { id: string };
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return reply.status(400).send({ error: 'ID de equipamento inválido.' });
    }

    const equipment = await prisma.equipment.findUnique({
      where: { id },
      include: {
        sector: true,
        tickets: {
          include: {
            requester: { select: { id: true, name: true } },
            technician: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        alerts: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    if (!equipment) {
      return reply.status(404).send({ error: 'Equipamento não encontrado.' });
    }

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const ticketsLast30d = equipment.tickets.filter((t) => t.createdAt >= thirtyDaysAgo).length;

    return reply.send({
      ...equipment,
      ticketsLast30d,
      needsPreventive: ticketsLast30d >= 5,
    });
  });

  app.post(
    '/equipments',
    { preHandler: [requireRoles('TECH', 'SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const parsed = createEquipmentSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
      }

      const existing = await prisma.equipment.findUnique({
        where: { assetCode: parsed.data.assetCode },
      });
      if (existing) {
        return reply
          .status(409)
          .send({ error: `Já existe um equipamento cadastrado com o ID ${parsed.data.assetCode}.` });
      }

      const created = await prisma.equipment.create({
        data: parsed.data,
        include: { sector: true },
      });

      return reply.status(201).send({
        ...created,
        totalTickets: 0,
        ticketsLast30d: 0,
        needsPreventive: false,
      });
    }
  );

  app.patch(
    '/equipments/:id',
    { preHandler: [requireRoles('TECH', 'ADMIN')] },
    async (request, reply) => {
      const params = request.params as { id: string };
      const id = Number(params.id);
      if (!Number.isInteger(id)) {
        return reply.status(400).send({ error: 'ID inválido.' });
      }

      const parsed = updateEquipmentSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
      }

      const updated = await prisma.equipment.update({
        where: { id },
        data: parsed.data,
        include: { sector: true },
      });

      return reply.send(updated);
    }
  );
}
