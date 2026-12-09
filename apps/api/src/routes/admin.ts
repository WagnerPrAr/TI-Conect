import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireRoles, type AuthUserPayload } from '../middleware/auth.js';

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
  app.get('/users', { preHandler: [requireRoles('ADMIN')] }, async () => {
    return prisma.user.findMany({
      select: USER_PUBLIC_SELECT,
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
  });

  app.post('/users', { preHandler: [requireRoles('ADMIN')] }, async (request, reply) => {
    const parsed = createUserSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
    }

    const { name, email, password, role, shift, sectorId } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return reply.status(409).send({ error: 'Já existe um usuário com este e-mail.' });
    }

    if (sectorId) {
      const sectorExists = await prisma.sector.findUnique({ where: { id: sectorId } });
      if (!sectorExists) {
        return reply.status(400).send({ error: 'Setor selecionado não existe.' });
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
      },
      select: USER_PUBLIC_SELECT,
    });

    return reply.status(201).send(created);
  });

  app.patch('/users/:id', { preHandler: [requireRoles('ADMIN')] }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id)) {
      return reply.status(400).send({ error: 'ID de usuário inválido.' });
    }

    const parsed = updateUserSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return reply.status(404).send({ error: 'Usuário não encontrado.' });
    }

    const actor = request.user as AuthUserPayload;
    if (
      id === actor.sub &&
      (parsed.data.active === false ||
        (parsed.data.role !== undefined && parsed.data.role !== 'ADMIN'))
    ) {
      return reply.status(400).send({
        error: 'Você não pode desativar ou remover privilégios de administrador da própria conta.',
      });
    }

    if (parsed.data.sectorId) {
      const sectorExists = await prisma.sector.findUnique({ where: { id: parsed.data.sectorId } });
      if (!sectorExists) {
        return reply.status(400).send({ error: 'Setor selecionado não existe.' });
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

    return reply.send(updated);
  });

  app.post('/sectors', { preHandler: [requireRoles('ADMIN')] }, async (request, reply) => {
    const parsed = createSectorSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
    }

    const name = parsed.data.name;
    const allSectors = await prisma.sector.findMany({ select: { name: true } });
    const duplicate = allSectors.some((s) => s.name.toLowerCase() === name.toLowerCase());
    if (duplicate) {
      return reply.status(409).send({ error: `O setor "${name}" já está cadastrado.` });
    }

    const created = await prisma.sector.create({ data: { name } });
    return reply.status(201).send(created);
  });

  app.delete('/sectors/:id', { preHandler: [requireRoles('ADMIN')] }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id)) {
      return reply.status(400).send({ error: 'ID de setor inválido.' });
    }

    const sector = await prisma.sector.findUnique({
      where: { id },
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
    return reply.send({ deleted: true });
  });
}
