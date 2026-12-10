import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireRoles, type AuthUserPayload } from '../middleware/auth.js';
import { computeSlaState } from '../lib/sla.js';
import { recordAuditLog } from '../lib/audit.js';
import { buildCostsReport, isPricedCost, roundCurrency } from '../lib/costs.js';

const updateAlertSchema = z.object({
  status: z.enum(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']),
});

function formatDuration(minutes: number): string {
  if (!minutes || minutes <= 0) return '—';
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

function escapeCsv(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function reportRoutes(app: FastifyInstance) {
  app.get(
    '/reports/summary',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request) => {
      const user = request.user as AuthUserPayload;
      const query = request.query as { days?: string };
      const days = Math.min(Math.max(Number(query.days) || 30, 1), 365);
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      const [tickets, triages, alerts] = await Promise.all([
        prisma.ticket.findMany({
          where: { organizationId: user.organizationId, createdAt: { gte: since } },
          include: {
            sector: true,
            equipment: true,
            technician: { select: { id: true, name: true } },
          },
        }),
        prisma.triageResponse.findMany({
          where: { organizationId: user.organizationId, createdAt: { gte: since } },
        }),
        prisma.preventiveAlert.findMany({
          where: { organizationId: user.organizationId },
          include: {
            equipment: { include: { sector: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
      ]);

      let closed = 0;
      let pending = 0;
      let canceled = 0;
      const resolutionMinutesList: number[] = [];

      const sectorMap = new Map<string, number>();
      const eqMap = new Map<string, { assetCode: string; model: string; sector: string; count: number }>();
      const urgencyMap: Record<string, number> = {
        CRITICAL: 0,
        HIGH: 0,
        MEDIUM: 0,
        LOW: 0,
        NONE: 0,
      };
      const techMap = new Map<string, { name: string; total: number; closed: number }>();
      let slaMet = 0;
      let slaBreached = 0;
      let slaAtRisk = 0;
      let slaOnTrack = 0;

      let totalCost = 0;
      let pricedCount = 0;
      let uninformedCount = 0;

      for (const t of tickets) {
        if (t.status === 'CLOSED') {
          closed++;
          if (t.closedAt) {
            const diffMin = (t.closedAt.getTime() - t.createdAt.getTime()) / 60000;
            if (diffMin >= 0) resolutionMinutesList.push(diffMin);
          }
        } else if (t.status === 'CANCELED') {
          canceled++;
        } else {
          pending++;
        }

        if (t.status !== 'CANCELED') {
          if (isPricedCost(t.maintenanceCost)) {
            totalCost += t.maintenanceCost;
            pricedCount += 1;
          } else if (t.status === 'CLOSED') {
            uninformedCount += 1;
          }
        }

        const sla = computeSlaState(t);
        if (sla.status === 'MET') slaMet++;
        else if (sla.status === 'BREACHED') slaBreached++;
        else if (sla.status === 'AT_RISK') slaAtRisk++;
        else if (sla.status === 'ON_TRACK') slaOnTrack++;

        sectorMap.set(t.sector.name, (sectorMap.get(t.sector.name) ?? 0) + 1);

        if (t.urgency in urgencyMap) {
          urgencyMap[t.urgency] += 1;
        }

        if (t.equipment) {
          const cur = eqMap.get(t.equipment.assetCode) ?? {
            assetCode: t.equipment.assetCode,
            model: `${t.equipment.type} · ${t.equipment.model}`,
            sector: t.sector.name,
            count: 0,
          };
          cur.count += 1;
          eqMap.set(t.equipment.assetCode, cur);
        }

        const techName = t.technician?.name ?? 'Não atribuído';
        const techCur = techMap.get(techName) ?? { name: techName, total: 0, closed: 0 };
        techCur.total += 1;
        if (t.status === 'CLOSED') techCur.closed += 1;
        techMap.set(techName, techCur);
      }

      const avgResolutionMinutes =
        resolutionMinutesList.length > 0
          ? resolutionMinutesList.reduce((a, b) => a + b, 0) / resolutionMinutesList.length
          : 0;

      const resolvedAtTriage = triages.filter((tr) => tr.resolvedAtTriage).length;
      const totalTriages = triages.length;
      const retentionRate =
        totalTriages > 0 ? Math.round((resolvedAtTriage / totalTriages) * 100) : 0;

      const totalNonCanceledSla = slaMet + slaBreached + slaAtRisk + slaOnTrack;
      const complianceRate =
        totalNonCanceledSla > 0
          ? Math.round(((totalNonCanceledSla - slaBreached) / totalNonCanceledSla) * 100)
          : 100;

      const roundedTotalCost = roundCurrency(totalCost);

      return {
        periodDays: days,
        totalTickets: tickets.length,
        statusBreakdown: { closed, pending, canceled },
        avgResolutionMinutes: Math.round(avgResolutionMinutes),
        avgResolutionFormatted: formatDuration(avgResolutionMinutes),
        triageStats: { resolvedAtTriage, totalTriages, retentionRate },
        slaStats: {
          met: slaMet,
          breached: slaBreached,
          atRisk: slaAtRisk,
          onTrack: slaOnTrack,
          complianceRate,
        },
        costStats: {
          totalCost: roundedTotalCost,
          averageCost: pricedCount > 0 ? roundCurrency(roundedTotalCost / pricedCount) : null,
          pricedCount,
          uninformedCount,
        },
        bySector: Array.from(sectorMap.entries())
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count),
        byUrgency: [
          { level: 'CRITICAL', label: 'Crítica', count: urgencyMap.CRITICAL },
          { level: 'HIGH', label: 'Alta', count: urgencyMap.HIGH },
          { level: 'MEDIUM', label: 'Média', count: urgencyMap.MEDIUM },
          { level: 'LOW', label: 'Baixa', count: urgencyMap.LOW },
          { level: 'NONE', label: 'Sem urgência', count: urgencyMap.NONE },
        ],
        byEquipment: Array.from(eqMap.values()).sort((a, b) => b.count - a.count),
        byTechnician: Array.from(techMap.values()).sort((a, b) => b.total - a.total),
        preventiveAlerts: alerts,
      };
    }
  );

  app.get(
    '/reports/costs',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request) => {
      const user = request.user as AuthUserPayload;
      const query = request.query as {
        days?: string;
        startDate?: string;
        endDate?: string;
        sectorId?: string;
        urgency?: string;
      };

      let days: number | null = 30;
      if (query.days === 'all' || query.days === '0') {
        days = null;
      } else if (query.days !== undefined) {
        const parsedDays = Number(query.days);
        days = Number.isFinite(parsedDays) && parsedDays > 0 ? Math.min(parsedDays, 3650) : 30;
      }

      const sectorId =
        query.sectorId && Number.isInteger(Number(query.sectorId)) ? Number(query.sectorId) : null;
      const urgency =
        query.urgency && ['NONE', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(query.urgency)
          ? query.urgency
          : null;

      const [tickets, equipments] = await Promise.all([
        prisma.ticket.findMany({
          where: { organizationId: user.organizationId },
          include: {
            sector: true,
            equipment: true,
            technician: { select: { name: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.equipment.findMany({
          where: { organizationId: user.organizationId },
          include: { sector: true },
          orderBy: { assetCode: 'asc' },
        }),
      ]);

      return buildCostsReport(
        tickets.map((t) => ({
          id: t.id,
          protocol: t.protocol,
          title: t.title,
          urgency: t.urgency,
          status: t.status,
          maintenanceCost: t.maintenanceCost,
          createdAt: t.createdAt,
          closedAt: t.closedAt,
          sectorId: t.sectorId,
          sectorName: t.sector.name,
          equipmentId: t.equipmentId,
          equipmentAssetCode: t.equipment?.assetCode ?? null,
          equipmentType: t.equipment?.type ?? null,
          equipmentModel: t.equipment?.model ?? null,
          equipmentStatus: t.equipment?.status ?? null,
          technicianName: t.technician?.name ?? null,
        })),
        equipments.map((eq) => ({
          id: eq.id,
          assetCode: eq.assetCode,
          type: eq.type,
          model: eq.model,
          status: eq.status,
          sectorId: eq.sectorId,
          sectorName: eq.sector.name,
        })),
        {
          days,
          startDate: query.startDate?.trim() || null,
          endDate: query.endDate?.trim() || null,
          sectorId,
          urgency,
        }
      );
    }
  );

  app.patch(
    '/alerts/:id',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const user = request.user as AuthUserPayload;
      const id = Number((request.params as { id: string }).id);
      if (!Number.isInteger(id)) return reply.status(400).send({ error: 'ID inválido.' });

      const parsed = updateAlertSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Status de alerta inválido.' });
      }

      const existing = await prisma.preventiveAlert.findFirst({
        where: { id, organizationId: user.organizationId },
      });
      if (!existing) {
        return reply.status(404).send({ error: 'Alerta não encontrado.' });
      }

      const updated = await prisma.preventiveAlert.update({
        where: { id },
        data: { status: parsed.data.status },
        include: { equipment: { include: { sector: true } } },
      });

      return reply.send(updated);
    }
  );

  app.get(
    '/reports/export.csv',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const user = request.user as AuthUserPayload;
      const query = request.query as { days?: string };
      const days = Math.min(Math.max(Number(query.days) || 30, 1), 365);
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      const tickets = await prisma.ticket.findMany({
        where: { organizationId: user.organizationId, createdAt: { gte: since } },
        include: {
          sector: true,
          equipment: true,
          requester: { select: { name: true } },
          technician: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      await recordAuditLog({
        organizationId: user.organizationId,
        actorId: user.sub,
        actorEmail: user.email,
        action: 'REPORT_EXPORTED',
        targetType: 'Report',
        details: `Exportação CSV (${days}d, ${tickets.length} chamados).`,
      });

      const header = [
        'Protocolo',
        'Data Abertura',
        'Titulo',
        'Setor',
        'Turno',
        'Equipamento',
        'Categoria',
        'Urgencia',
        'Status',
        'SLA Status',
        'Solicitante',
        'Tecnico',
        'Custo Manutencao (R$)',
      ].join(',');

      const rows = tickets.map((t) =>
        [
          t.protocol,
          t.createdAt.toISOString(),
          t.title,
          t.sector.name,
          t.shift,
          t.equipment?.assetCode ?? '',
          t.category,
          t.urgency,
          t.status,
          computeSlaState(t).status,
          t.requester.name,
          t.technician?.name ?? '',
          isPricedCost(t.maintenanceCost) ? t.maintenanceCost.toFixed(2) : '',
        ]
          .map(escapeCsv)
          .join(',')
      );

      const csv = '\uFEFF' + [header, ...rows].join('\n');

      return reply
        .header('Content-Type', 'text/csv; charset=utf-8')
        .header('Content-Disposition', `attachment; filename="ti-conect-relatorio-${days}d.csv"`)
        .send(csv);
    }
  );
}
