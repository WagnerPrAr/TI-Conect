import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, type AuthUserPayload } from '../middleware/auth.js';
import { computeSlaDueAt, computeSlaState } from '../lib/sla.js';
import { emitRealtimeEvent } from '../lib/eventBus.js';
import { formatBrl, roundCurrency } from '../lib/costs.js';

const URGENCY_WEIGHT: Record<string, number> = {
  CRITICAL: 5,
  HIGH: 4,
  MEDIUM: 3,
  LOW: 2,
  NONE: 1,
};

const CHAT_ELIGIBLE_URGENCIES = new Set(['MEDIUM', 'HIGH', 'CRITICAL']);

const triageAnswersSchema = z.record(z.string(), z.boolean());

const resolvedTriageSchema = z.object({
  answers: triageAnswersSchema,
});

const ALLOWED_IMAGE_DATA_URL = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

const createTicketSchema = z.object({
  title: z.string().trim().min(4, 'Descreva um título curto (mínimo 4 caracteres).').max(120),
  description: z.string().trim().min(8, 'Detalhe o problema (mínimo 8 caracteres).').max(2000),
  category: z.string().trim().min(2, 'Selecione a categoria.'),
  urgency: z.enum(['NONE', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  sectorId: z.coerce.number().int().positive('Selecione o setor.'),
  shift: z.string().trim().min(2, 'Informe o turno.'),
  equipmentId: z.coerce.number().int().positive().nullable().optional(),
  attachmentDataUrl: z
    .string()
    .max(1_500_000, 'Anexo muito grande (máx ~1 MB).')
    .refine(
      (val) => !val || ALLOWED_IMAGE_DATA_URL.test(val),
      'Formato de imagem inválido. Envie PNG, JPG, WEBP ou GIF.'
    )
    .nullable()
    .optional(),
  triageAnswers: triageAnswersSchema.optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['OPEN', 'ANALYZING', 'IN_PROGRESS', 'WAITING_RESOURCE', 'CLOSED', 'CANCELED']),
  note: z.string().trim().max(1000).optional(),
  maintenanceCost: z
    .union([z.number().min(0, 'O custo de manutenção não pode ser negativo.').max(10_000_000), z.null()])
    .optional(),
});

const createNoteSchema = z.object({
  note: z.string().trim().min(2, 'Escreva uma observação.').max(1000),
});

const createChatSchema = z.object({
  message: z.string().trim().min(1, 'Digite uma mensagem.').max(1000),
});

async function generateProtocol(organizationId: number): Promise<string> {
  const existing = await prisma.ticket.findMany({
    where: { organizationId },
    select: { protocol: true },
  });
  let maxNumber = 482;
  for (const row of existing) {
    const match = /^TC-(\d+)$/.exec(row.protocol);
    if (match) {
      const num = Number(match[1]);
      if (Number.isFinite(num) && num > maxNumber) {
        maxNumber = num;
      }
    }
  }
  return `TC-${String(maxNumber + 1).padStart(4, '0')}`;
}

async function getTicketForUser(id: number, user: AuthUserPayload) {
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      sector: true,
      equipment: true,
      requester: { select: { id: true, name: true, shift: true, email: true } },
      technician: { select: { id: true, name: true } },
      triage: true,
      logs: {
        include: { author: { select: { id: true, name: true, role: true } } },
        orderBy: { createdAt: 'asc' },
      },
      chatMessages: {
        include: { sender: { select: { id: true, name: true, role: true } } },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!ticket || ticket.organizationId !== user.organizationId) {
    return { error: 404 as const, ticket: null };
  }
  if (user.role === 'USER' && ticket.requesterId !== user.sub) {
    return { error: 403 as const, ticket: null };
  }
  return {
    error: null,
    ticket: {
      ...ticket,
      sla: computeSlaState(ticket),
    },
  };
}

export async function ticketRoutes(app: FastifyInstance) {
  app.get('/tickets', { preHandler: [authenticate] }, async (request) => {
    const user = request.user as AuthUserPayload;

    const where =
      user.role === 'USER'
        ? { organizationId: user.organizationId, requesterId: user.sub }
        : { organizationId: user.organizationId };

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

    return tickets
      .sort((a, b) => (URGENCY_WEIGHT[b.urgency] ?? 0) - (URGENCY_WEIGHT[a.urgency] ?? 0))
      .map((t) => ({
        ...t,
        sla: computeSlaState(t),
      }));
  });

  app.get('/tickets/:id', { preHandler: [authenticate] }, async (request, reply) => {
    const user = request.user as AuthUserPayload;
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id)) {
      return reply.status(400).send({ error: 'ID de chamado inválido.' });
    }

    const result = await getTicketForUser(id, user);
    if (result.error === 404) return reply.status(404).send({ error: 'Chamado não encontrado.' });
    if (result.error === 403) return reply.status(403).send({ error: 'Acesso negado a este chamado.' });

    return reply.send(result.ticket);
  });

  app.post('/triage/resolved', { preHandler: [authenticate] }, async (request, reply) => {
    const user = request.user as AuthUserPayload;
    const parsed = resolvedTriageSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Respostas da triagem inválidas.' });
    }

    const record = await prisma.triageResponse.create({
      data: {
        organizationId: user.organizationId,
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

    const validSector = await prisma.sector.findFirst({
      where: { id: sectorId, organizationId: user.organizationId },
    });
    if (!validSector) {
      return reply.status(400).send({ error: 'Setor inválido para esta organização.' });
    }

    if (equipmentId) {
      const validEquipment = await prisma.equipment.findFirst({
        where: { id: equipmentId, organizationId: user.organizationId },
      });
      if (!validEquipment) {
        return reply.status(400).send({ error: 'Equipamento inválido para esta organização.' });
      }
      if (validEquipment.status === 'RETIRED') {
        return reply
          .status(400)
          .send({ error: 'Este equipamento está desativado e não pode receber novos chamados.' });
      }
    }

    const org = await prisma.organization.findUnique({
      where: { id: user.organizationId },
      select: { preventiveThreshold: true },
    });
    const preventiveThreshold = org?.preventiveThreshold ?? 5;

    const protocol = await generateProtocol(user.organizationId);
    const now = new Date();
    const slaDueAt = computeSlaDueAt(urgency, now);

    const created = await prisma.ticket.create({
      data: {
        protocol,
        title,
        description,
        category,
        urgency,
        status: 'OPEN',
        organizationId: user.organizationId,
        sectorId,
        shift,
        requesterId: user.sub,
        equipmentId: equipmentId ?? null,
        attachmentPath: attachmentDataUrl || null,
        slaDueAt,
        triage: triageAnswers
          ? {
              create: {
                organizationId: user.organizationId,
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

    emitRealtimeEvent({
      type: 'ticket:created',
      organizationId: user.organizationId,
      ticketId: created.id,
      protocol: created.protocol,
      title: created.title,
      urgency: created.urgency,
      sectorId: created.sectorId,
      requesterId: created.requesterId,
    });

    let preventiveAlertCreated = false;
    if (created.equipmentId) {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const recentCount = await prisma.ticket.count({
        where: {
          organizationId: user.organizationId,
          equipmentId: created.equipmentId,
          createdAt: { gte: thirtyDaysAgo },
        },
      });

      if (recentCount >= preventiveThreshold) {
        const existingOpenAlert = await prisma.preventiveAlert.findFirst({
          where: {
            organizationId: user.organizationId,
            equipmentId: created.equipmentId,
            status: 'OPEN',
          },
        });
        if (!existingOpenAlert) {
          await prisma.preventiveAlert.create({
            data: {
              organizationId: user.organizationId,
              equipmentId: created.equipmentId,
              incidentCount: recentCount,
              reason: `Equipamento atingiu ${recentCount} chamados nos últimos 30 dias.`,
            },
          });
          preventiveAlertCreated = true;

          emitRealtimeEvent({
            type: 'alert:created',
            organizationId: user.organizationId,
            equipmentId: created.equipmentId,
            assetCode: created.equipment?.assetCode ?? '',
            incidentCount: recentCount,
          });
        }
      }
    }

    return reply.status(201).send({
      ...created,
      sla: computeSlaState(created),
      preventiveAlertCreated,
    });
  });

  app.patch('/tickets/:id/status', { preHandler: [authenticate] }, async (request, reply) => {
    const user = request.user as AuthUserPayload;
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id)) {
      return reply.status(400).send({ error: 'ID inválido.' });
    }

    const parsed = updateStatusSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
    }

    const existing = await prisma.ticket.findUnique({ where: { id } });
    if (!existing || existing.organizationId !== user.organizationId) {
      return reply.status(404).send({ error: 'Chamado não encontrado.' });
    }

    const canManageStatus = ['TECH', 'SUPERVISOR', 'ADMIN'].includes(user.role);
    const isRequesterCanceling =
      user.role === 'USER' &&
      existing.requesterId === user.sub &&
      existing.status === 'OPEN' &&
      parsed.data.status === 'CANCELED';

    if (!canManageStatus && !isRequesterCanceling) {
      return reply.status(403).send({ error: 'Sem permissão para alterar o status deste chamado.' });
    }

    const isClosing = parsed.data.status === 'CLOSED' || parsed.data.status === 'CANCELED';
    const hasCostInput =
      canManageStatus &&
      parsed.data.status === 'CLOSED' &&
      parsed.data.maintenanceCost !== undefined;
    const resolvedCost = hasCostInput
      ? parsed.data.maintenanceCost === null
        ? null
        : roundCurrency(parsed.data.maintenanceCost as number)
      : undefined;

    const baseNote =
      parsed.data.note && parsed.data.note.length > 0
        ? parsed.data.note
        : `Status alterado de ${existing.status} para ${parsed.data.status}.`;

    const fullNote =
      resolvedCost !== undefined && resolvedCost !== null
        ? `${baseNote} (Custo de manutenção: ${formatBrl(resolvedCost)})`
        : baseNote;

    await prisma.ticket.update({
      where: { id },
      data: {
        status: parsed.data.status,
        technicianId: canManageStatus ? user.sub : existing.technicianId,
        firstResponseAt:
          canManageStatus && !existing.firstResponseAt ? new Date() : existing.firstResponseAt,
        closedAt: isClosing ? new Date() : null,
        ...(resolvedCost !== undefined ? { maintenanceCost: resolvedCost } : {}),
        logs: {
          create: {
            authorId: user.sub,
            oldStatus: existing.status,
            newStatus: parsed.data.status,
            note: fullNote,
          },
        },
      },
    });

    emitRealtimeEvent({
      type: 'ticket:updated',
      organizationId: user.organizationId,
      ticketId: existing.id,
      protocol: existing.protocol,
      status: parsed.data.status,
      urgency: existing.urgency,
      sectorId: existing.sectorId,
      requesterId: existing.requesterId,
    });

    const refreshed = await getTicketForUser(id, user);
    return reply.send(refreshed.ticket);
  });

  app.post('/tickets/:id/notes', { preHandler: [authenticate] }, async (request, reply) => {
    const user = request.user as AuthUserPayload;
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id)) return reply.status(400).send({ error: 'ID inválido.' });

    const parsed = createNoteSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Observação inválida.' });
    }

    const check = await getTicketForUser(id, user);
    if (check.error === 404) return reply.status(404).send({ error: 'Chamado não encontrado.' });
    if (check.error === 403) return reply.status(403).send({ error: 'Acesso negado.' });

    if (
      ['TECH', 'SUPERVISOR', 'ADMIN'].includes(user.role) &&
      !check.ticket!.firstResponseAt
    ) {
      await prisma.ticket.update({
        where: { id },
        data: { firstResponseAt: new Date() },
      });
    }

    const log = await prisma.ticketLog.create({
      data: {
        ticketId: id,
        authorId: user.sub,
        note: parsed.data.note,
      },
      include: { author: { select: { id: true, name: true, role: true } } },
    });

    return reply.status(201).send(log);
  });

  app.post('/tickets/:id/chat', { preHandler: [authenticate] }, async (request, reply) => {
    const user = request.user as AuthUserPayload;
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id)) return reply.status(400).send({ error: 'ID inválido.' });

    const parsed = createChatSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Mensagem inválida.' });
    }

    const check = await getTicketForUser(id, user);
    if (check.error === 404) return reply.status(404).send({ error: 'Chamado não encontrado.' });
    if (check.error === 403) return reply.status(403).send({ error: 'Acesso negado.' });

    const ticket = check.ticket!;
    if (!CHAT_ELIGIBLE_URGENCIES.has(ticket.urgency)) {
      return reply.status(400).send({
        error:
          'O Chat Emergencial está disponível apenas para chamados com urgência acima de Baixa (Média, Alta ou Crítica).',
      });
    }

    if (user.role === 'USER' && ticket.urgency !== 'CRITICAL' && ticket.chatMessages.length === 0) {
      return reply.status(403).send({
        error: 'Em chamados de urgência Média ou Alta, o chat emergencial deve ser iniciado pela equipe de TI.',
      });
    }

    if (
      ['TECH', 'SUPERVISOR', 'ADMIN'].includes(user.role) &&
      !ticket.firstResponseAt
    ) {
      await prisma.ticket.update({
        where: { id },
        data: { firstResponseAt: new Date() },
      });
    }

    const message = await prisma.chatMessage.create({
      data: {
        ticketId: id,
        senderId: user.sub,
        message: parsed.data.message,
      },
      include: { sender: { select: { id: true, name: true, role: true } } },
    });

    emitRealtimeEvent({
      type: 'chat:message',
      organizationId: user.organizationId,
      ticketId: ticket.id,
      protocol: ticket.protocol,
      senderId: user.sub,
      senderName: message.sender.name,
      message: message.message,
      sectorId: ticket.sectorId,
      requesterId: ticket.requesterId,
    });

    return reply.status(201).send(message);
  });
}
