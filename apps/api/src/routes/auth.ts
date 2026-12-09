import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, type AuthUserPayload } from '../middleware/auth.js';

const loginSchema = z.object({
  email: z.string().email('Informe um e-mail válido.'),
  password: z.string().min(4, 'Informe a senha.'),
});

const RATE_LIMIT_MAX_ATTEMPTS = 15;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export interface AuthRoutesOptions {
  enableRateLimit?: boolean;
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
      include: { sector: true },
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
      },
    });
  });

  app.get('/auth/me', { preHandler: [authenticate] }, async (request, reply) => {
    const payload = request.user as AuthUserPayload;
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { sector: true },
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
    });
  });
}
