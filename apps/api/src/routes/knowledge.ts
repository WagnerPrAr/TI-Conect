import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireRoles, type AuthUserPayload } from '../middleware/auth.js';

const createArticleSchema = z.object({
  title: z.string().trim().min(4, 'Informe um título (mínimo 4 caracteres).').max(140),
  category: z.string().trim().min(2, 'Informe a categoria.').max(50),
  summary: z.string().trim().min(6, 'Informe um resumo curto.').max(300),
  steps: z.string().trim().min(8, 'Descreva o passo a passo de resolução.').max(3000),
});

export async function knowledgeRoutes(app: FastifyInstance) {
  app.get('/knowledge', { preHandler: [authenticate] }, async (request) => {
    const user = request.user as AuthUserPayload;
    const query = request.query as { q?: string; category?: string };
    const search = query.q?.trim().toLowerCase() ?? '';
    const category = query.category?.trim().toLowerCase() ?? '';

    const articles = await prisma.knowledgeArticle.findMany({
      where: { published: true, organizationId: user.organizationId },
      orderBy: { updatedAt: 'desc' },
    });

    return articles.filter((art) => {
      if (category && art.category.toLowerCase() !== category) return false;
      if (search) {
        const hay = `${art.title} ${art.summary} ${art.steps} ${art.category}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
  });

  app.post(
    '/knowledge',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const parsed = createArticleSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
      }

      const user = request.user as AuthUserPayload;
      const created = await prisma.knowledgeArticle.create({
        data: {
          ...parsed.data,
          published: true,
          authorId: user.sub,
          organizationId: user.organizationId,
        },
      });

      return reply.status(201).send(created);
    }
  );

  app.delete(
    '/knowledge/:id',
    { preHandler: [requireRoles('SUPERVISOR', 'ADMIN')] },
    async (request, reply) => {
      const user = request.user as AuthUserPayload;
      const id = Number((request.params as { id: string }).id);
      if (!Number.isInteger(id)) {
        return reply.status(400).send({ error: 'ID inválido.' });
      }

      const existing = await prisma.knowledgeArticle.findFirst({
        where: { id, organizationId: user.organizationId },
      });
      if (!existing) {
        return reply.status(404).send({ error: 'Artigo não encontrado.' });
      }

      await prisma.knowledgeArticle.delete({ where: { id } });
      return reply.send({ deleted: true });
    }
  );
}
