export const SLA_POLICY_MINUTES: Record<
  string,
  { firstResponse: number; resolution: number }
> = {
  CRITICAL: { firstResponse: 15, resolution: 120 },
  HIGH: { firstResponse: 60, resolution: 480 },
  MEDIUM: { firstResponse: 240, resolution: 1440 },
  LOW: { firstResponse: 480, resolution: 2880 },
  NONE: { firstResponse: 1440, resolution: 4320 },
};

export type SlaStatus = 'MET' | 'BREACHED' | 'AT_RISK' | 'ON_TRACK' | 'CANCELED';

export interface SlaState {
  dueAt: string;
  targetMinutes: number;
  firstResponseTargetMinutes: number;
  remainingMinutes: number;
  status: SlaStatus;
}

function getPolicy(urgency: string) {
  return SLA_POLICY_MINUTES[urgency] ?? SLA_POLICY_MINUTES.MEDIUM;
}

export function computeSlaDueAt(urgency: string, createdAt: Date): Date {
  const policy = getPolicy(urgency);
  return new Date(createdAt.getTime() + policy.resolution * 60_000);
}

export function computeSlaState(
  ticket: {
    urgency: string;
    status: string;
    createdAt: Date;
    closedAt?: Date | null;
    slaDueAt?: Date | null;
  },
  now = new Date()
): SlaState {
  const policy = getPolicy(ticket.urgency);
  const due = ticket.slaDueAt ?? computeSlaDueAt(ticket.urgency, ticket.createdAt);

  if (ticket.status === 'CANCELED') {
    return {
      dueAt: due.toISOString(),
      targetMinutes: policy.resolution,
      firstResponseTargetMinutes: policy.firstResponse,
      remainingMinutes: 0,
      status: 'CANCELED',
    };
  }

  if (ticket.status === 'CLOSED') {
    const ref = ticket.closedAt ?? now;
    const remainingMinutes = Math.round((due.getTime() - ref.getTime()) / 60_000);
    return {
      dueAt: due.toISOString(),
      targetMinutes: policy.resolution,
      firstResponseTargetMinutes: policy.firstResponse,
      remainingMinutes,
      status: remainingMinutes >= 0 ? 'MET' : 'BREACHED',
    };
  }

  const remainingMinutes = Math.round((due.getTime() - now.getTime()) / 60_000);
  let status: SlaStatus = 'ON_TRACK';
  if (remainingMinutes < 0) {
    status = 'BREACHED';
  } else if (remainingMinutes <= Math.ceil(policy.resolution * 0.25)) {
    status = 'AT_RISK';
  }

  return {
    dueAt: due.toISOString(),
    targetMinutes: policy.resolution,
    firstResponseTargetMinutes: policy.firstResponse,
    remainingMinutes,
    status,
  };
}
