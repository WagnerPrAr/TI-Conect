import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, type AuthUserPayload } from '../middleware/auth.js';

const loginSchema = z.object({
  email: z.string().email('Informe um e-mail válido.'),
  password: z.string().min(4, 'Informe a senha.'),
});

const registerOrgSchema = z.object({
  organizationName: z
    .string()
    .trim()
    .min(2, 'Informe o nome da empresa ou instituição.')
    .max(80),
  adminName: z.string().trim().min(2, 'Informe o nome do administrador.').max(100),
  email: z
    .string()
    .trim()
    .email('Informe um e-mail válido.')
    .transform((v) => v.toLowerCase()),
  password: z.string().min(6, 'A senha deve ter no mínimo 6 caracteres.').max(100),
  plan: z.enum(['STARTER', 'PRO', 'ENTERPRISE']).default('STARTER'),
});

const RATE_LIMIT_MAX_ATTEMPTS = 15;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export interface AuthRoutesOptions {
  enableRateLimit?: boolean;
}

function toSlug(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'empresa';
}

function serializeOrg(org: {
  id: number;
  name: string;
  slug: string;
  plan: string;
  defaultTheme: string;
  preventiveThreshold: number;
  onboardingDone: boolean;
}) {
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    plan: org.plan,
    defaultTheme: org.defaultTheme,
    preventiveThreshold: org.preventiveThreshold,
    onboardingDone: org.onboardingDone,
  };
}

export async function authRoutes(app: FastifyInstance, options: AuthRoutesOptions = {}) {
  const enableRateLimit = options.enableRateLimit ?? process.env.NODE_ENV !== 'test';
  const failedAttempts = new Map<string, { count: number; resetAt: number }>();

  app.post('/auth/login', async (request, reply) => {
    const now = Date.now();
    const clientIp = request.ip || 'unknown';

    if (enableRateLimit) {
      const entry = failedAttempts.get(clientIp);
      if (entry) {
        if (entry.resetAt <= now) {
          failedAttempts.delete(clientIp);
        } else if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) {
          return reply.status(429).send({
            error: 'Muitas tentativas de login. Aguarde alguns minutos antes de tentar novamente.',
          });
        }
      }
    }

    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
    }

    const { email, password } = parsed.data;
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: { sector: true, organization: true },
    });

    const recordFailure = () => {
      if (!enableRateLimit) return;
      const cur = failedAttempts.get(clientIp);
      if (!cur || cur.resetAt <= now) {
        failedAttempts.set(clientIp, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
      } else {
        cur.count += 1;
      }
    };

    if (!user || !user.active) {
      recordFailure();
      return reply.status(401).send({ error: 'E-mail ou senha incorretos.' });
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      recordFailure();
      return reply.status(401).send({ error: 'E-mail ou senha incorretos.' });
    }

    failedAttempts.delete(clientIp);

    const payload: AuthUserPayload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role as AuthUserPayload['role'],
      sectorId: user.sectorId,
      organizationId: user.organizationId,
    };

    const token = app.jwt.sign(payload, { expiresIn: '12h' });

    return reply.send({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        shift: user.shift,
        sector: user.sector?.name ?? 'Sem setor',
        organizationId: user.organizationId,
        organization: serializeOrg(user.organization),
      },
    });
  });

  app.post('/auth/register-organization', async (request, reply) => {
    const parsed = registerOrgSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
    }

    const { organizationName, adminName, email, password, plan } = parsed.data;

    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      return reply.status(409).send({ error: 'Já existe uma conta cadastrada com este e-mail.' });
    }

    let slug = toSlug(organizationName);
    const existingSlug = await prisma.organization.findUnique({ where: { slug } });
    if (existingSlug) {
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const created = await prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: organizationName,
          slug,
          plan,
          defaultTheme: 'indigo',
          preventiveThreshold: 5,
          onboardingDone: false,
        },
      });

      const tiSector = await tx.sector.create({
        data: {
          name: 'TI',
          organizationId: org.id,
        },
      });

      const adminUser = await tx.user.create({
        data: {
          name: adminName,
          email,
          passwordHash,
          role: 'ADMIN',
          shift: 'Comercial',
          sectorId: tiSector.id,
          organizationId: org.id,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: org.id,
          actorId: adminUser.id,
          actorEmail: adminUser.email,
          action: 'ORG_REGISTERED',
          targetType: 'Organization',
          targetId: String(org.id),
          details: `Organização "${org.name}" (plano ${org.plan}) criada.`,
        },
      });

      return { org, tiSector, adminUser };
    });

    const payload: AuthUserPayload = {
      sub: created.adminUser.id,
      email: created.adminUser.email,
      name: created.adminUser.name,
      role: 'ADMIN',
      sectorId: created.tiSector.id,
      organizationId: created.org.id,
    };

    const token = app.jwt.sign(payload, { expiresIn: '12h' });

    return reply.status(201).send({
      token,
      user: {
        id: created.adminUser.id,
        name: created.adminUser.name,
        email: created.adminUser.email,
        role: created.adminUser.role,
        shift: created.adminUser.shift,
        sector: created.tiSector.name,
        organizationId: created.org.id,
        organization: serializeOrg(created.org),
      },
    });
  });

  app.get('/auth/me', { preHandler: [authenticate] }, async (request, reply) => {
    const payload = request.user as AuthUserPayload;
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { sector: true, organization: true },
    });

    if (!user) {
      return reply.status(404).send({ error: 'Usuário não encontrado.' });
    }

    return reply.send({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      shift: user.shift,
      sector: user.sector?.name ?? 'Sem setor',
      organizationId: user.organizationId,
      organization: serializeOrg(user.organization),
    });
  });
}
