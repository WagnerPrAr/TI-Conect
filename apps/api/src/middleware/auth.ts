import type { FastifyReply, FastifyRequest } from 'fastify';

export interface AuthUserPayload {
  sub: number;
  email: string;
  name: string;
  role: 'USER' | 'TECH' | 'SUPERVISOR' | 'ADMIN';
  sectorId: number | null;
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify();
  } catch {
    return reply.status(401).send({ error: 'Não autorizado. Faça login novamente.' });
  }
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
