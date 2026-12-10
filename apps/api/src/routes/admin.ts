import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireRoles, type AuthUserPayload } from '../middleware/auth.js';
import { recordAuditLog } from '../lib/audit.js';

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome completo.').max(100),
  email: z.string().trim().email('Informe um e-mail válido.').transform((v) => v.toLowerCase()),
  password: z.string().min(6, 'A senha deve ter no mínimo 6 caracteres.').max(100),
  role: z.enum(['USER', 'TECH', 'SUPERVISOR', 'ADMIN']),
  shift: z.string().trim().min(2, 'Informe o turno.').max(50).default('1º Turno'),
  sectorId: z.coerce.number().int().positive().nullable().optional(),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: z.enum(['USER', 'TECH', 'SUPERVISOR', 'ADMIN']).optional(),
  shift: z.string().trim().min(2).max(50).optional(),
  sectorId: z.coerce.number().int().positive().nullable().optional(),
  active: z.boolean().optional(),
  password: z.string().min(6, 'A senha deve ter no mínimo 6 caracteres.').max(100).optional(),
});

const createSectorSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do setor.').max(60),
});

const updateOrgSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da empresa.').max(80).optional(),
  defaultTheme: z.enum(['indigo', 'navy', 'graphite', 'teal']).optional(),
  preventiveThreshold: z.coerce.number().int().min(2).max(50).optional(),
  onboardingDone: z.boolean().optional(),
});

const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  shift: true,
  active: true,
  sectorId: true,
  sector: { select: { id: true, name: true } },
  createdAt: true,
  _count: {
    select: {
      requestedTickets: true,
      assignedTickets: true,
    },
  },
} as const;

export async function adminRoutes(app: FastifyInstance) {
  app.get('/users', { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] }, async (request) => {
    const actor = request.user as AuthUserPayload;
    return prisma.user.findMany({
      where: { organizationId: actor.organizationId },
      select: USER_PUBLIC_SELECT,
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
  });

  app.post(
    '/users',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const actor = request.user as AuthUserPayload;
      const parsed = createUserSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
      }

      const { name, email, password, role, shift, sectorId } = parsed.data;

      if (actor.role === 'SUPERVISOR' && role === 'ADMIN') {
        return reply
          .status(403)
          .send({ error: 'Supervisores não podem criar contas de Gestor/Admin.' });
      }

      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        return reply.status(409).send({ error: 'Já existe um usuário com este e-mail.' });
      }

      if (sectorId) {
        const sectorExists = await prisma.sector.findFirst({
          where: { id: sectorId, organizationId: actor.organizationId },
        });
        if (!sectorExists) {
          return reply.status(400).send({ error: 'Setor selecionado não existe nesta organização.' });
        }
      }

      const passwordHash = await bcrypt.hash(password, 10);

      const created = await prisma.user.create({
        data: {
          name,
          email,
          passwordHash,
          role,
          shift,
          sectorId: sectorId ?? null,
          organizationId: actor.organizationId,
        },
        select: USER_PUBLIC_SELECT,
      });

      await recordAuditLog({
        organizationId: actor.organizationId,
        actorId: actor.sub,
        actorEmail: actor.email,
        action: 'USER_CREATED',
        targetType: 'User',
        targetId: created.id,
        details: `Usuário "${created.email}" (${created.role}) cadastrado.`,
      });

      return reply.status(201).send(created);
    }
  );

  app.patch(
    '/users/:id',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const actor = request.user as AuthUserPayload;
      const id = Number((request.params as { id: string }).id);
      if (!Number.isInteger(id)) {
        return reply.status(400).send({ error: 'ID de usuário inválido.' });
      }

      const parsed = updateUserSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
      }

      const existing = await prisma.user.findFirst({
        where: { id, organizationId: actor.organizationId },
      });
      if (!existing) {
        return reply.status(404).send({ error: 'Usuário não encontrado.' });
      }

      if (
        actor.role === 'SUPERVISOR' &&
        (existing.role === 'ADMIN' || parsed.data.role === 'ADMIN')
      ) {
        return reply.status(403).send({
          error: 'Supervisores não podem modificar ou promover contas de Gestor/Admin.',
        });
      }

      if (
        id === actor.sub &&
        (parsed.data.active === false ||
          (parsed.data.role !== undefined && parsed.data.role !== actor.role))
      ) {
        return reply.status(400).send({
          error: 'Você não pode desativar ou alterar o perfil de acesso da própria conta.',
        });
      }

      if (parsed.data.sectorId) {
        const sectorExists = await prisma.sector.findFirst({
          where: { id: parsed.data.sectorId, organizationId: actor.organizationId },
        });
        if (!sectorExists) {
          return reply.status(400).send({ error: 'Setor selecionado não existe nesta organização.' });
        }
      }

      const updateData: {
        name?: string;
        role?: string;
        shift?: string;
        sectorId?: number | null;
        active?: boolean;
        passwordHash?: string;
      } = {};

      if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
      if (parsed.data.role !== undefined) updateData.role = parsed.data.role;
      if (parsed.data.shift !== undefined) updateData.shift = parsed.data.shift;
      if (parsed.data.sectorId !== undefined) updateData.sectorId = parsed.data.sectorId;
      if (parsed.data.active !== undefined) updateData.active = parsed.data.active;
      if (parsed.data.password !== undefined) {
        updateData.passwordHash = await bcrypt.hash(parsed.data.password, 10);
      }

      const updated = await prisma.user.update({
        where: { id },
        data: updateData,
        select: USER_PUBLIC_SELECT,
      });

      await recordAuditLog({
        organizationId: actor.organizationId,
        actorId: actor.sub,
        actorEmail: actor.email,
        action: 'USER_UPDATED',
        targetType: 'User',
        targetId: updated.id,
        details: `Alterado "${updated.email}" (role=${updated.role}, active=${updated.active}).`,
      });

      return reply.send(updated);
    }
  );

  app.post(
    '/users/:id/anonymize',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const actor = request.user as AuthUserPayload;
      const id = Number((request.params as { id: string }).id);
      if (!Number.isInteger(id)) {
        return reply.status(400).send({ error: 'ID de usuário inválido.' });
      }

      if (id === actor.sub) {
        return reply.status(400).send({
          error: 'Você não pode anonimizar a sua própria conta.',
        });
      }

      const existing = await prisma.user.findFirst({
        where: { id, organizationId: actor.organizationId },
      });
      if (!existing) {
        return reply.status(404).send({ error: 'Usuário não encontrado.' });
      }

      if (actor.role === 'SUPERVISOR' && existing.role === 'ADMIN') {
        return reply.status(403).send({
          error: 'Supervisores não podem anonimizar contas de Gestor/Admin.',
        });
      }

      const randomSecret = crypto.randomBytes(24).toString('hex');
      const passwordHash = await bcrypt.hash(randomSecret, 10);

      const anonymized = await prisma.user.update({
        where: { id },
        data: {
          name: `Usuário Anonimizado #${id}`,
          email: `anon-${id}-${Date.now()}@anonymized.local`,
          passwordHash,
          active: false,
        },
        select: USER_PUBLIC_SELECT,
      });

      await recordAuditLog({
        organizationId: actor.organizationId,
        actorId: actor.sub,
        actorEmail: actor.email,
        action: 'USER_ANONYMIZED',
        targetType: 'User',
        targetId: id,
        details: `Conta #${id} anonimizada conforme LGPD.`,
      });

      return reply.send(anonymized);
    }
  );

  app.post(
    '/sectors',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const actor = request.user as AuthUserPayload;
      const parsed = createSectorSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
      }

      const name = parsed.data.name;
      const allSectors = await prisma.sector.findMany({
        where: { organizationId: actor.organizationId },
        select: { name: true },
      });
      const duplicate = allSectors.some((s) => s.name.toLowerCase() === name.toLowerCase());
      if (duplicate) {
        return reply.status(409).send({ error: `O setor "${name}" já está cadastrado.` });
      }

      const created = await prisma.sector.create({
        data: { name, organizationId: actor.organizationId },
      });

      await recordAuditLog({
        organizationId: actor.organizationId,
        actorId: actor.sub,
        actorEmail: actor.email,
        action: 'SECTOR_CREATED',
        targetType: 'Sector',
        targetId: created.id,
        details: `Setor "${created.name}" criado.`,
      });

      return reply.status(201).send(created);
    }
  );

  app.delete(
    '/sectors/:id',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const actor = request.user as AuthUserPayload;
      const id = Number((request.params as { id: string }).id);
      if (!Number.isInteger(id)) {
        return reply.status(400).send({ error: 'ID de setor inválido.' });
      }

      const sector = await prisma.sector.findFirst({
        where: { id, organizationId: actor.organizationId },
        include: {
          _count: {
            select: { users: true, equipments: true, tickets: true },
          },
        },
      });

      if (!sector) {
        return reply.status(404).send({ error: 'Setor não encontrado.' });
      }

      const inUseCount = sector._count.users + sector._count.equipments + sector._count.tickets;
      if (inUseCount > 0) {
        return reply.status(409).send({
          error: 'Setor em uso por usuários, equipamentos ou chamados.',
        });
      }

      await prisma.sector.delete({ where: { id } });

      await recordAuditLog({
        organizationId: actor.organizationId,
        actorId: actor.sub,
        actorEmail: actor.email,
        action: 'SECTOR_DELETED',
        targetType: 'Sector',
        targetId: id,
        details: `Setor "${sector.name}" removido.`,
      });

      return reply.send({ deleted: true });
    }
  );

  app.get('/organization', { preHandler: [authenticate] }, async (request, reply) => {
    const user = request.user as AuthUserPayload;
    const org = await prisma.organization.findUnique({
      where: { id: user.organizationId },
      select: {
        id: true,
        name: true,
        slug: true,
        plan: true,
        defaultTheme: true,
        preventiveThreshold: true,
        onboardingDone: true,
        createdAt: true,
      },
    });
    if (!org) return reply.status(404).send({ error: 'Organização não encontrada.' });
    return reply.send(org);
  });

  app.patch(
    '/organization',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const actor = request.user as AuthUserPayload;
      const parsed = updateOrgSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
      }

      const updated = await prisma.organization.update({
        where: { id: actor.organizationId },
        data: parsed.data,
        select: {
          id: true,
          name: true,
          slug: true,
          plan: true,
          defaultTheme: true,
          preventiveThreshold: true,
          onboardingDone: true,
          createdAt: true,
        },
      });

      await recordAuditLog({
        organizationId: actor.organizationId,
        actorId: actor.sub,
        actorEmail: actor.email,
        action: 'ORG_UPDATED',
        targetType: 'Organization',
        targetId: updated.id,
        details: `Configuração atualizada (tema=${updated.defaultTheme}, limitePreventiva=${updated.preventiveThreshold}, onboarding=${updated.onboardingDone}).`,
      });

      return reply.send(updated);
    }
  );

  app.get('/audit-logs', { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] }, async (request) => {
    const actor = request.user as AuthUserPayload;
    return prisma.auditLog.findMany({
      where: { organizationId: actor.organizationId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  });
}
