import type { FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '../lib/prisma.js';

export interface AuthUserPayload {
  sub: number;
  email: string;
  name: string;
  role: 'USER' | 'TECH' | 'SUPERVISOR' | 'ADMIN';
  sectorId: number | null;
  organizationId: number;
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify();
  } catch {
    return reply.status(401).send({ error: 'Não autorizado. Faça login novamente.' });
  }

  const payload = request.user as AuthUserPayload;
  const dbUser = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      sectorId: true,
      organizationId: true,
      active: true,
    },
  });

  if (!dbUser || !dbUser.active) {
    return reply.status(401).send({ error: 'Conta desativada ou sessão inválida.' });
  }

  request.user = {
    sub: dbUser.id,
    email: dbUser.email,
    name: dbUser.name,
    role: dbUser.role as AuthUserPayload['role'],
    sectorId: dbUser.sectorId,
    organizationId: dbUser.organizationId,
  } satisfies AuthUserPayload;
}

export function requireRoles(...roles: AuthUserPayload['role'][]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    await authenticate(request, reply);
    if (reply.sent) return;

    const user = request.user as AuthUserPayload;
    if (!roles.includes(user.role)) {
      return reply.status(403).send({ error: 'Permissão insuficiente para esta ação.' });
    }
  };
}
