import { AlertOctagon, AlertTriangle, CheckCircle2, Circle, Info } from 'lucide-react';

export type UrgencyLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';

const URGENCY_META: Record<
  UrgencyLevel,
  { label: string; bg: string; text: string; bar: string; Icon: typeof AlertOctagon }
> = {
  CRITICAL: {
    label: 'Crítica',
    bg: 'var(--urg-critical-bg)',
    text: 'var(--urg-critical-text)',
    bar: 'var(--urg-critical)',
    Icon: AlertOctagon,
  },
  HIGH: {
    label: 'Alta',
    bg: 'var(--urg-high-bg)',
    text: 'var(--urg-high-text)',
    bar: 'var(--urg-high)',
    Icon: AlertTriangle,
  },
  MEDIUM: {
    label: 'Média',
    bg: 'var(--urg-medium-bg)',
    text: 'var(--urg-medium-text)',
    bar: 'var(--urg-medium)',
    Icon: Info,
  },
  LOW: {
    label: 'Baixa',
    bg: 'var(--urg-low-bg)',
    text: 'var(--urg-low-text)',
    bar: 'var(--urg-low)',
    Icon: CheckCircle2,
  },
  NONE: {
    label: 'Sem urgência',
    bg: 'var(--urg-none-bg)',
    text: 'var(--urg-none-text)',
    bar: 'var(--urg-none)',
    Icon: Circle,
  },
};

export function getUrgencyBarColor(level: string): string {
  return URGENCY_META[(level as UrgencyLevel) in URGENCY_META ? (level as UrgencyLevel) : 'NONE'].bar;
}

export function UrgencyBadge({ level }: { level: string }) {
  const meta =
    URGENCY_META[(level as UrgencyLevel) in URGENCY_META ? (level as UrgencyLevel) : 'NONE'];
  const Icon = meta.Icon;

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap"
      style={{ backgroundColor: meta.bg, color: meta.text }}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {meta.label}
    </span>
  );
}
