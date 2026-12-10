export interface CostTicketInput {
  id: number;
  protocol: string;
  title: string;
  urgency: string;
  status: string;
  maintenanceCost: number | null;
  createdAt: Date | string;
  closedAt: Date | string | null;
  sectorId?: number;
  sectorName?: string;
  equipmentId?: number | null;
  equipmentAssetCode?: string | null;
  equipmentType?: string | null;
  equipmentModel?: string | null;
  equipmentStatus?: string | null;
  technicianName?: string | null;
}

export interface CostEquipmentInput {
  id: number;
  assetCode: string;
  type: string;
  model: string;
  status: string;
  sectorId: number;
  sectorName: string;
}

export interface CostPeriodBucket {
  key: string;
  label: string;
  year: string;
  totalCost: number;
  count: number;
  avgCost: number;
}

export interface EquipmentCostBreakdown {
  totalCost: number;
  averageCost: number | null;
  pricedCount: number;
  uninformedCount: number;
  monthly: CostPeriodBucket[];
  annual: CostPeriodBucket[];
}

export interface CostReportFilters {
  days?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  sectorId?: number | null;
  urgency?: string | null;
}

const MONTH_NAMES_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const URGENCY_LABELS: Array<{ level: string; label: string }> = [
  { level: 'CRITICAL', label: 'Crítica' },
  { level: 'HIGH', label: 'Alta' },
  { level: 'MEDIUM', label: 'Média' },
  { level: 'LOW', label: 'Baixa' },
  { level: 'NONE', label: 'Sem urgência' },
];

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function isPricedCost(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function getRefDate(ticket: { createdAt: Date | string; closedAt: Date | string | null }): Date {
  const raw = ticket.closedAt ?? ticket.createdAt;
  return raw instanceof Date ? raw : new Date(raw);
}

function groupByPeriod(tickets: Array<{ maintenanceCost: number; refDate: Date }>) {
  const monthlyMap = new Map<string, { year: string; label: string; totalCost: number; count: number }>();
  const annualMap = new Map<string, { year: string; label: string; totalCost: number; count: number }>();

  for (const t of tickets) {
    const yearNum = t.refDate.getUTCFullYear();
    const monthNum = t.refDate.getUTCMonth() + 1;
    const yearStr = String(yearNum);
    const monthKey = `${yearStr}-${String(monthNum).padStart(2, '0')}`;
    const monthLabel = `${MONTH_NAMES_PT[monthNum - 1]}/${yearStr}`;

    const mCur = monthlyMap.get(monthKey) ?? {
      year: yearStr,
      label: monthLabel,
      totalCost: 0,
      count: 0,
    };
    mCur.totalCost = roundCurrency(mCur.totalCost + t.maintenanceCost);
    mCur.count += 1;
    monthlyMap.set(monthKey, mCur);

    const aCur = annualMap.get(yearStr) ?? {
      year: yearStr,
      label: yearStr,
      totalCost: 0,
      count: 0,
    };
    aCur.totalCost = roundCurrency(aCur.totalCost + t.maintenanceCost);
    aCur.count += 1;
    annualMap.set(yearStr, aCur);
  }

  const monthly: CostPeriodBucket[] = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, v]) => ({
      key,
      label: v.label,
      year: v.year,
      totalCost: v.totalCost,
      count: v.count,
      avgCost: roundCurrency(v.totalCost / v.count),
    }));

  const annual: CostPeriodBucket[] = Array.from(annualMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, v]) => ({
      key,
      label: v.label,
      year: v.year,
      totalCost: v.totalCost,
      count: v.count,
      avgCost: roundCurrency(v.totalCost / v.count),
    }));

  return { monthly, annual };
}

export function buildEquipmentCostBreakdown(
  tickets: Array<{
    status: string;
    maintenanceCost: number | null;
    createdAt: Date | string;
    closedAt: Date | string | null;
  }>
): EquipmentCostBreakdown {
  const nonCanceled = tickets.filter((t) => t.status !== 'CANCELED');
  const priced = nonCanceled
    .filter((t) => isPricedCost(t.maintenanceCost))
    .map((t) => ({
      maintenanceCost: t.maintenanceCost as number,
      refDate: getRefDate(t),
    }));

  const uninformedCount = nonCanceled.filter(
    (t) => t.status === 'CLOSED' && !isPricedCost(t.maintenanceCost)
  ).length;

  const totalCost = roundCurrency(priced.reduce((sum, t) => sum + t.maintenanceCost, 0));
  const pricedCount = priced.length;
  const averageCost = pricedCount > 0 ? roundCurrency(totalCost / pricedCount) : null;
  const { monthly, annual } = groupByPeriod(priced);

  return {
    totalCost,
    averageCost,
    pricedCount,
    uninformedCount,
    monthly,
    annual,
  };
}

export function buildCostsReport(
  tickets: CostTicketInput[],
  equipments: CostEquipmentInput[],
  filters: CostReportFilters
) {
  let startMs: number | null = null;
  let endMs: number | null = null;

  if (filters.startDate || filters.endDate) {
    if (filters.startDate) {
      const parsed = Date.parse(`${filters.startDate}T00:00:00.000Z`);
      if (Number.isFinite(parsed)) startMs = parsed;
    }
    if (filters.endDate) {
      const parsed = Date.parse(`${filters.endDate}T23:59:59.999Z`);
      if (Number.isFinite(parsed)) endMs = parsed;
    }
  } else if (filters.days && filters.days > 0) {
    startMs = Date.now() - filters.days * 24 * 60 * 60 * 1000;
  }

  const nonCanceled = tickets.filter((t) => t.status !== 'CANCELED');

  // Filtro de dimensão (setor/urgência) sem janela temporal para catálogo mensal/anual por equipamento
  const dimensionFiltered = nonCanceled.filter((t) => {
    if (filters.sectorId && t.sectorId !== filters.sectorId) return false;
    if (filters.urgency && t.urgency !== filters.urgency) return false;
    return true;
  });

  // Filtro completo com janela temporal para gráficos e KPIs do período
  const periodFiltered = dimensionFiltered.filter((t) => {
    const ms = getRefDate(t).getTime();
    if (startMs !== null && ms < startMs) return false;
    if (endMs !== null && ms > endMs) return false;
    return true;
  });

  const pricedTickets = periodFiltered.filter((t) => isPricedCost(t.maintenanceCost));
  const uninformedTicketsCount = periodFiltered.filter(
    (t) => t.status === 'CLOSED' && !isPricedCost(t.maintenanceCost)
  ).length;

  const totalCost = roundCurrency(
    pricedTickets.reduce((sum, t) => sum + (t.maintenanceCost as number), 0)
  );
  const pricedTicketsCount = pricedTickets.length;
  const averageCost =
    pricedTicketsCount > 0 ? roundCurrency(totalCost / pricedTicketsCount) : null;

  const sectorAgg = new Map<number, { sectorId: number; name: string; totalCost: number; count: number }>();
  const urgencyAgg = new Map<string, { totalCost: number; count: number }>();
  const periodTopEqAgg = new Map<string, { assetCode: string; model: string; totalCost: number; count: number }>();

  for (const t of pricedTickets) {
    const cost = t.maintenanceCost as number;
    const secId = t.sectorId ?? 0;
    const secName = t.sectorName ?? 'Geral';
    const secCur = sectorAgg.get(secId) ?? {
      sectorId: secId,
      name: secName,
      totalCost: 0,
      count: 0,
    };
    secCur.totalCost = roundCurrency(secCur.totalCost + cost);
    secCur.count += 1;
    sectorAgg.set(secId, secCur);

    const urgCur = urgencyAgg.get(t.urgency) ?? { totalCost: 0, count: 0 };
    urgCur.totalCost = roundCurrency(urgCur.totalCost + cost);
    urgCur.count += 1;
    urgencyAgg.set(t.urgency, urgCur);

    if (t.equipmentAssetCode) {
      const eqCur = periodTopEqAgg.get(t.equipmentAssetCode) ?? {
        assetCode: t.equipmentAssetCode,
        model: `${t.equipmentType ?? ''} · ${t.equipmentModel ?? ''}`.replace(/^ · /, ''),
        totalCost: 0,
        count: 0,
      };
      eqCur.totalCost = roundCurrency(eqCur.totalCost + cost);
      eqCur.count += 1;
      periodTopEqAgg.set(t.equipmentAssetCode, eqCur);
    }
  }

  const bySector = Array.from(sectorAgg.values())
    .map((s) => ({
      ...s,
      avgCost: roundCurrency(s.totalCost / s.count),
    }))
    .sort((a, b) => b.totalCost - a.totalCost);

  const byUrgency = URGENCY_LABELS.map(({ level, label }) => {
    const agg = urgencyAgg.get(level);
    const count = agg?.count ?? 0;
    const sum = agg?.totalCost ?? 0;
    return {
      level,
      label,
      totalCost: sum,
      count,
      avgCost: count > 0 ? roundCurrency(sum / count) : null,
    };
  });

  const timeline = groupByPeriod(
    pricedTickets.map((t) => ({
      maintenanceCost: t.maintenanceCost as number,
      refDate: getRefDate(t),
    }))
  );

  const topEquipment =
    Array.from(periodTopEqAgg.values()).sort((a, b) => b.totalCost - a.totalCost)[0] ?? null;

  const equipmentsCatalog = equipments
    .filter((eq) => !filters.sectorId || eq.sectorId === filters.sectorId)
    .map((eq) => {
      const eqTickets = dimensionFiltered.filter((t) => t.equipmentId === eq.id);
      const breakdown = buildEquipmentCostBreakdown(eqTickets);
      return {
        id: eq.id,
        assetCode: eq.assetCode,
        type: eq.type,
        model: eq.model,
        status: eq.status,
        sectorId: eq.sectorId,
        sectorName: eq.sectorName,
        totalCost: breakdown.totalCost,
        pricedCount: breakdown.pricedCount,
        uninformedCount: breakdown.uninformedCount,
        avgCost: breakdown.averageCost,
        monthly: breakdown.monthly,
        annual: breakdown.annual,
      };
    })
    .sort((a, b) => b.totalCost - a.totalCost || a.assetCode.localeCompare(b.assetCode));

  const records = pricedTickets
    .map((t) => ({
      id: t.id,
      protocol: t.protocol,
      title: t.title,
      urgency: t.urgency,
      status: t.status,
      maintenanceCost: t.maintenanceCost as number,
      date: getRefDate(t).toISOString(),
      sectorId: t.sectorId ?? 0,
      sectorName: t.sectorName ?? 'Geral',
      equipmentId: t.equipmentId ?? null,
      equipmentAssetCode: t.equipmentAssetCode ?? null,
      equipmentModel: t.equipmentModel ?? null,
      technicianName: t.technicianName ?? null,
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  return {
    filters: {
      days: filters.days ?? null,
      startDate: filters.startDate ?? null,
      endDate: filters.endDate ?? null,
      sectorId: filters.sectorId ?? null,
      urgency: filters.urgency ?? null,
    },
    totalCost,
    averageCost,
    pricedTicketsCount,
    uninformedTicketsCount,
    topEquipment,
    bySector,
    byUrgency,
    timelineMonthly: timeline.monthly,
    timelineAnnual: timeline.annual,
    equipmentsCatalog,
    records,
  };
}
