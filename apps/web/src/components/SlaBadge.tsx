import { CheckCircle2, Clock } from 'lucide-react';

export type SlaStatus = 'MET' | 'BREACHED' | 'AT_RISK' | 'ON_TRACK' | 'CANCELED';

export interface SlaState {
  dueAt: string;
  targetMinutes: number;
  firstResponseTargetMinutes: number;
  remainingMinutes: number;
  status: SlaStatus;
}

function formatRemaining(minutes: number): string {
  const abs = Math.abs(Math.round(minutes));
  if (abs < 60) return `${abs}m`;
  if (abs < 1440) {
    const hrs = Math.floor(abs / 60);
    const mins = abs % 60;
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  }
  const days = Math.floor(abs / 1440);
  return `${days}d`;
}

export function SlaBadge({ sla }: { sla?: SlaState }) {
  if (!sla || sla.status === 'CANCELED') return null;

  if (sla.status === 'MET') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap"
        style={{ backgroundColor: 'var(--urg-low-bg)', color: 'var(--urg-low-text)' }}
      >
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
        SLA cumprido
      </span>
    );
  }

  if (sla.status === 'BREACHED') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap"
        style={{ backgroundColor: 'var(--urg-critical-bg)', color: 'var(--urg-critical-text)' }}
      >
        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
        SLA vencido · {formatRemaining(sla.remainingMinutes)}
      </span>
    );
  }

  if (sla.status === 'AT_RISK') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap"
        style={{ backgroundColor: 'var(--urg-high-bg)', color: 'var(--urg-high-text)' }}
      >
        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
        SLA em risco · {formatRemaining(sla.remainingMinutes)}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums whitespace-nowrap"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        color: 'var(--text-muted)',
      }}
    >
      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
      SLA · {formatRemaining(sla.remainingMinutes)}
    </span>
  );
}
