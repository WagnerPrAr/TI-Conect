import { prisma } from './prisma.js';

export interface AuditLogInput {
  organizationId: number;
  actorId?: number | null;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId?: string | number | null;
  details?: string | null;
}

export async function recordAuditLog(params: AuditLogInput) {
  return prisma.auditLog.create({
    data: {
      organizationId: params.organizationId,
      actorId: params.actorId ?? null,
      actorEmail: params.actorEmail,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId !== undefined && params.targetId !== null ? String(params.targetId) : null,
      details: params.details ?? null,
    },
  });
}
