import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, type AuthUserPayload } from '../middleware/auth.js';

const loginSchema = z.object({
  email: z.string().email('Informe um e-mail válido.'),
  password: z.string().min(4, 'Informe a senha.'),
});

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
    }

    const { email, password } = parsed.data;
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: { sector: true },
    });

    if (!user || !user.active) {
      return reply.status(401).send({ error: 'E-mail ou senha incorretos.' });
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      return reply.status(401).send({ error: 'E-mail ou senha incorretos.' });
    }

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
