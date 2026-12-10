import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireRoles, type AuthUserPayload } from '../middleware/auth.js';
import { recordAuditLog } from '../lib/audit.js';
import { buildEquipmentCostBreakdown, isPricedCost, roundCurrency } from '../lib/costs.js';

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

const importEquipmentsSchema = z.object({
  items: z
    .array(
      z.object({
        assetCode: z
          .string()
          .trim()
          .min(2)
          .max(30)
          .transform((v) => v.toUpperCase()),
        type: z.string().trim().min(2).max(50),
        model: z.string().trim().min(2).max(100),
        sectorName: z.string().trim().min(2).max(60),
      })
    )
    .min(1, 'Envie ao menos 1 equipamento para importação.')
    .max(200, 'Limite de 200 equipamentos por importação.'),
});

export async function equipmentRoutes(app: FastifyInstance) {
  app.get('/sectors', { preHandler: [authenticate] }, async (request) => {
    const user = request.user as AuthUserPayload;
    return prisma.sector.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: 'asc' },
    });
  });

  app.get('/equipments', { preHandler: [authenticate] }, async (request) => {
    const user = request.user as AuthUserPayload;
    const query = request.query as { q?: string };
    const search = query.q?.trim().toLowerCase();
    const canManageEquipments = user.role === 'SUPERVISOR' || user.role === 'ADMIN';

    if (!canManageEquipments) {
      const usable = await prisma.equipment.findMany({
        where: {
          organizationId: user.organizationId,
          status: { not: 'RETIRED' },
        },
        include: { sector: true },
        orderBy: { assetCode: 'asc' },
      });

      const formattedBasic = usable.map((eq) => ({
        id: eq.id,
        assetCode: eq.assetCode,
        type: eq.type,
        model: eq.model,
        status: eq.status,
        sectorId: eq.sectorId,
        sector: eq.sector,
      }));

      if (!search) return formattedBasic;
      return formattedBasic.filter((eq) =>
        `${eq.assetCode} ${eq.type} ${eq.model} ${eq.sector.name}`.toLowerCase().includes(search)
      );
    }

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [org, equipments] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: user.organizationId },
        select: { preventiveThreshold: true },
      }),
      prisma.equipment.findMany({
        where: { organizationId: user.organizationId },
        include: {
          sector: true,
          tickets: {
            select: {
              id: true,
              status: true,
              maintenanceCost: true,
              createdAt: true,
            },
          },
        },
        orderBy: { assetCode: 'asc' },
      }),
    ]);

    const threshold = org?.preventiveThreshold ?? 5;

    const formatted = equipments.map((eq) => {
      const ticketsLast30d = eq.tickets.filter((t) => t.createdAt >= thirtyDaysAgo).length;
      const priced = eq.tickets.filter(
        (t) => t.status !== 'CANCELED' && isPricedCost(t.maintenanceCost)
      );
      const totalMaintenanceCost = roundCurrency(
        priced.reduce((sum, t) => sum + (t.maintenanceCost as number), 0)
      );

      return {
        id: eq.id,
        assetCode: eq.assetCode,
        type: eq.type,
        model: eq.model,
        status: eq.status,
        sectorId: eq.sectorId,
        sector: eq.sector,
        totalTickets: eq.tickets.length,
        ticketsLast30d,
        needsPreventive: ticketsLast30d >= threshold,
        totalMaintenanceCost,
        pricedTicketsCount: priced.length,
      };
    });

    if (!search) return formatted;

    return formatted.filter((eq) =>
      `${eq.assetCode} ${eq.type} ${eq.model} ${eq.sector.name}`.toLowerCase().includes(search)
    );
  });

  app.get(
    '/equipments/:id/history',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const user = request.user as AuthUserPayload;
      const params = request.params as { id: string };
      const id = Number(params.id);
      if (!Number.isInteger(id)) {
        return reply.status(400).send({ error: 'ID de equipamento inválido.' });
      }

      const [org, equipment] = await Promise.all([
        prisma.organization.findUnique({
          where: { id: user.organizationId },
          select: { preventiveThreshold: true },
        }),
        prisma.equipment.findFirst({
          where: { id, organizationId: user.organizationId },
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
        }),
      ]);

      if (!equipment) {
        return reply.status(404).send({ error: 'Equipamento não encontrado.' });
      }

      const threshold = org?.preventiveThreshold ?? 5;
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const ticketsLast30d = equipment.tickets.filter((t) => t.createdAt >= thirtyDaysAgo).length;
      const costSummary = buildEquipmentCostBreakdown(equipment.tickets);

      return reply.send({
        ...equipment,
        ticketsLast30d,
        needsPreventive: ticketsLast30d >= threshold,
        costSummary,
      });
    }
  );

  app.post(
    '/equipments',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const user = request.user as AuthUserPayload;
      const parsed = createEquipmentSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
      }

      const validSector = await prisma.sector.findFirst({
        where: { id: parsed.data.sectorId, organizationId: user.organizationId },
      });
      if (!validSector) {
        return reply.status(400).send({ error: 'Setor inválido para esta organização.' });
      }

      const existing = await prisma.equipment.findUnique({
        where: {
          organizationId_assetCode: {
            organizationId: user.organizationId,
            assetCode: parsed.data.assetCode,
          },
        },
      });
      if (existing) {
        return reply
          .status(409)
          .send({ error: `Já existe um equipamento cadastrado com o ID ${parsed.data.assetCode}.` });
      }

      const created = await prisma.equipment.create({
        data: {
          ...parsed.data,
          organizationId: user.organizationId,
        },
        include: { sector: true },
      });

      await recordAuditLog({
        organizationId: user.organizationId,
        actorId: user.sub,
        actorEmail: user.email,
        action: 'EQUIPMENT_CREATED',
        targetType: 'Equipment',
        targetId: created.id,
        details: `Equipamento ${created.assetCode} (${created.type} · ${created.model}) cadastrado no setor ${created.sector.name}.`,
      });

      return reply.status(201).send({
        ...created,
        totalTickets: 0,
        ticketsLast30d: 0,
        needsPreventive: false,
        totalMaintenanceCost: 0,
        pricedTicketsCount: 0,
      });
    }
  );

  app.post(
    '/equipments/import',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const user = request.user as AuthUserPayload;
      const parsed = importEquipmentsSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
      }

      const sectors = await prisma.sector.findMany({
        where: { organizationId: user.organizationId },
      });
      const sectorMap = new Map<string, number>();
      for (const s of sectors) {
        sectorMap.set(s.name.toLowerCase(), s.id);
      }

      let created = 0;
      let skipped = 0;
      const errors: string[] = [];

      for (const item of parsed.data.items) {
        try {
          let sectorId = sectorMap.get(item.sectorName.toLowerCase());
          if (!sectorId) {
            const newSector = await prisma.sector.create({
              data: { name: item.sectorName, organizationId: user.organizationId },
            });
            sectorId = newSector.id;
            sectorMap.set(newSector.name.toLowerCase(), sectorId);
          }

          const existing = await prisma.equipment.findUnique({
            where: {
              organizationId_assetCode: {
                organizationId: user.organizationId,
                assetCode: item.assetCode,
              },
            },
          });

          if (existing) {
            skipped += 1;
            continue;
          }

          await prisma.equipment.create({
            data: {
              assetCode: item.assetCode,
              type: item.type,
              model: item.model,
              sectorId,
              organizationId: user.organizationId,
            },
          });
          created += 1;
        } catch (err) {
          errors.push(
            `${item.assetCode}: ${err instanceof Error ? err.message : 'erro inesperado'}`
          );
        }
      }

      await recordAuditLog({
        organizationId: user.organizationId,
        actorId: user.sub,
        actorEmail: user.email,
        action: 'EQUIPMENTS_IMPORTED',
        targetType: 'Equipment',
        details: `Importação CSV: ${created} criado(s), ${skipped} ignorado(s).`,
      });

      return reply.status(201).send({ created, skipped, errors });
    }
  );

  app.patch(
    '/equipments/:id',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const user = request.user as AuthUserPayload;
      const params = request.params as { id: string };
      const id = Number(params.id);
      if (!Number.isInteger(id)) {
        return reply.status(400).send({ error: 'ID inválido.' });
      }

      const parsed = updateEquipmentSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
      }

      const existing = await prisma.equipment.findFirst({
        where: { id, organizationId: user.organizationId },
      });
      if (!existing) {
        return reply.status(404).send({ error: 'Equipamento não encontrado.' });
      }

      if (parsed.data.sectorId) {
        const validSector = await prisma.sector.findFirst({
          where: { id: parsed.data.sectorId, organizationId: user.organizationId },
        });
        if (!validSector) {
          return reply.status(400).send({ error: 'Setor inválido para esta organização.' });
        }
      }

      const updated = await prisma.equipment.update({
        where: { id },
        data: parsed.data,
        include: { sector: true },
      });

      await recordAuditLog({
        organizationId: user.organizationId,
        actorId: user.sub,
        actorEmail: user.email,
        action: 'EQUIPMENT_UPDATED',
        targetType: 'Equipment',
        targetId: updated.id,
        details: `Equipamento ${updated.assetCode} atualizado (status=${updated.status}, setor=${updated.sector.name}).`,
      });

      return reply.send(updated);
    }
  );
}
