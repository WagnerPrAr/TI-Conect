import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, type AuthUserPayload } from '../middleware/auth.js';

const URGENCY_WEIGHT: Record<string, number> = {
  CRITICAL: 5,
  HIGH: 4,
  MEDIUM: 3,
  LOW: 2,
  NONE: 1,
};

const triageAnswersSchema = z.record(z.string(), z.boolean());

const resolvedTriageSchema = z.object({
  answers: triageAnswersSchema,
});

const createTicketSchema = z.object({
  title: z.string().trim().min(4, 'Descreva um título curto (mínimo 4 caracteres).').max(120),
  description: z.string().trim().min(8, 'Detalhe o problema (mínimo 8 caracteres).').max(2000),
  category: z.string().trim().min(2, 'Selecione a categoria.'),
  urgency: z.enum(['NONE', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  sectorId: z.coerce.number().int().positive('Selecione o setor.'),
  shift: z.string().trim().min(2, 'Informe o turno.'),
  equipmentId: z.coerce.number().int().positive().nullable().optional(),
  attachmentDataUrl: z.string().max(1_500_000, 'Anexo muito grande (máx ~1 MB).').nullable().optional(),
  triageAnswers: triageAnswersSchema.optional(),
});

async function generateProtocol(): Promise<string> {
  const last = await prisma.ticket.findFirst({
    orderBy: { id: 'desc' },
    select: { id: true },
  });
  const nextNumber = 483 + (last?.id ?? 0);
  return `TC-${String(nextNumber).padStart(4, '0')}`;
}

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

  app.post('/triage/resolved', { preHandler: [authenticate] }, async (request, reply) => {
    const parsed = resolvedTriageSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Respostas da triagem inválidas.' });
    }

    const record = await prisma.triageResponse.create({
      data: {
        answersJson: JSON.stringify(parsed.data.answers),
        resolvedAtTriage: true,
      },
    });

    return reply.status(201).send({ id: record.id, resolvedAtTriage: true });
  });

  app.post('/tickets', { preHandler: [authenticate] }, async (request, reply) => {
    const user = request.user as AuthUserPayload;
    const parsed = createTicketSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
    }

    const {
      title,
      description,
      category,
      urgency,
      sectorId,
      shift,
      equipmentId,
      attachmentDataUrl,
      triageAnswers,
    } = parsed.data;

    const protocol = await generateProtocol();

    const created = await prisma.ticket.create({
      data: {
        protocol,
        title,
        description,
        category,
        urgency,
        status: 'OPEN',
        sectorId,
        shift,
        requesterId: user.sub,
        equipmentId: equipmentId ?? null,
        attachmentPath: attachmentDataUrl ?? null,
        triage: triageAnswers
          ? {
              create: {
                answersJson: JSON.stringify(triageAnswers),
                resolvedAtTriage: false,
              },
            }
          : undefined,
        logs: {
          create: {
            authorId: user.sub,
            newStatus: 'OPEN',
            note: 'Chamado aberto pela plataforma web após checklist de triagem.',
          },
        },
      },
      include: {
        sector: true,
        equipment: true,
        requester: { select: { id: true, name: true, shift: true } },
        technician: { select: { id: true, name: true } },
      },
    });

    // Regra de Alerta Preventivo (4.2.10): >= 5 chamados em 30 dias no mesmo equipamento
    let preventiveAlertCreated = false;
    if (created.equipmentId) {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const recentCount = await prisma.ticket.count({
        where: {
          equipmentId: created.equipmentId,
          createdAt: { gte: thirtyDaysAgo },
        },
      });

      if (recentCount >= 5) {
        const existingOpenAlert = await prisma.preventiveAlert.findFirst({
          where: { equipmentId: created.equipmentId, status: 'OPEN' },
        });
        if (!existingOpenAlert) {
          await prisma.preventiveAlert.create({
            data: {
              equipmentId: created.equipmentId,
              incidentCount: recentCount,
              reason: `Equipamento atingiu ${recentCount} chamados nos últimos 30 dias.`,
            },
          });
          preventiveAlertCreated = true;
        }
      }
    }

    return reply.status(201).send({
      ...created,
      preventiveAlertCreated,
    });
  });
}
