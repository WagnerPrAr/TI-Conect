import { useEffect, useMemo, useState } from 'react';
import { Calendar, DollarSign, Filter, Info, Laptop } from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '../stores/authStore';
import { UrgencyBadge } from './UrgencyBadge';

interface PeriodCostBucket {
  key: string;
  label: string;
  year: string;
  totalCost: number;
  count: number;
  avgCost: number;
}

interface EquipmentCostCatalogItem {
  id: number;
  assetCode: string;
  type: string;
  model: string;
  status: string;
  sectorId: number;
  sectorName: string;
  totalCost: number;
  pricedCount: number;
  uninformedCount: number;
  avgCost: number | null;
  monthly: PeriodCostBucket[];
  annual: PeriodCostBucket[];
}

interface CostReportData {
  totalCost: number;
  averageCost: number | null;
  pricedTicketsCount: number;
  uninformedTicketsCount: number;
  topEquipment: { assetCode: string; model: string; totalCost: number; count: number } | null;
  bySector: Array<{ sectorId: number; name: string; totalCost: number; count: number; avgCost: number }>;
  byUrgency: Array<{
    level: string;
    label: string;
    totalCost: number;
    count: number;
    avgCost: number | null;
  }>;
  timelineMonthly: PeriodCostBucket[];
  timelineAnnual: PeriodCostBucket[];
  equipmentsCatalog: EquipmentCostCatalogItem[];
  records: Array<{
    id: number;
    protocol: string;
    title: string;
    urgency: string;
    status: string;
    maintenanceCost: number;
    date: string;
    sectorName: string;
    equipmentAssetCode: string | null;
    equipmentModel: string | null;
    technicianName: string | null;
  }>;
}

interface SectorOption {
  id: number;
  name: string;
}

const URGENCY_COLORS: Record<string, string> = {
  CRITICAL: 'var(--urg-critical)',
  HIGH: 'var(--urg-high)',
  MEDIUM: 'var(--urg-medium)',
  LOW: 'var(--urg-low)',
  NONE: 'var(--urg-none)',
};

function formatBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

export function MaintenanceCostPanel() {
  const { token } = useAuthStore();

  const [periodPreset, setPeriodPreset] = useState<'30' | '90' | '180' | '365' | 'all' | 'custom'>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sectorFilter, setSectorFilter] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('');

  const [chartGranularity, setChartGranularity] = useState<'monthly' | 'annual'>('monthly');
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string>('all');
  const [eqPeriodMode, setEqPeriodMode] = useState<'monthly' | 'annual'>('monthly');
  const [eqYearFilter, setEqYearFilter] = useState<string>('all');

  const [sectors, setSectors] = useState<SectorOption[]>([]);
  const [data, setData] = useState<CostReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    fetch('/api/sectors', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((list) => {
        if (Array.isArray(list)) setSectors(list);
      })
      .catch(() => {
        // Silently ignore sector dropdown error
      });
  }, [token]);

  useEffect(() => {
    if (!token) return;
    if (periodPreset === 'custom' && !startDate && !endDate) return;

    const params = new URLSearchParams();
    if (periodPreset === 'custom') {
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
    } else {
      params.set('days', periodPreset);
    }
    if (sectorFilter) params.set('sectorId', sectorFilter);
    if (urgencyFilter) params.set('urgency', urgencyFilter);

    setLoading(true);
    fetch(`/api/reports/costs?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? 'Erro ao carregar relatório de custos.');
        setData(json);
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : 'Erro ao carregar custos.');
      })
      .finally(() => setLoading(false));
  }, [token, periodPreset, startDate, endDate, sectorFilter, urgencyFilter]);

  const timelineBuckets = useMemo(() => {
    if (!data) return [];
    return chartGranularity === 'monthly' ? data.timelineMonthly : data.timelineAnnual;
  }, [data, chartGranularity]);

  const maxTimelineCost = useMemo(
    () => Math.max(...timelineBuckets.map((b) => b.totalCost), 1),
    [timelineBuckets]
  );

  const maxSectorCost = useMemo(
    () => Math.max(...(data?.bySector.map((s) => s.totalCost) ?? [1]), 1),
    [data]
  );

  const maxUrgencyCost = useMemo(
    () => Math.max(...(data?.byUrgency.map((u) => u.totalCost) ?? [1]), 1),
    [data]
  );

  const selectedEquipment = useMemo(() => {
    if (!data || selectedEquipmentId === 'all') return null;
    return data.equipmentsCatalog.find((e) => String(e.id) === selectedEquipmentId) ?? null;
  }, [data, selectedEquipmentId]);

  const eqAvailableYears = useMemo(() => {
    const source = selectedEquipment ? selectedEquipment.monthly : data?.timelineMonthly ?? [];
    return Array.from(new Set(source.map((b) => b.year))).sort((a, b) => b.localeCompare(a));
  }, [selectedEquipment, data]);

  const selectedEquipmentBuckets = useMemo(() => {
    if (!selectedEquipment) return [];
    if (eqPeriodMode === 'annual') return selectedEquipment.annual;
    if (eqYearFilter === 'all') return selectedEquipment.monthly;
    return selectedEquipment.monthly.filter((b) => b.year === eqYearFilter);
  }, [selectedEquipment, eqPeriodMode, eqYearFilter]);

  const maxEqBucketCost = useMemo(
    () => Math.max(...selectedEquipmentBuckets.map((b) => b.totalCost), 1),
    [selectedEquipmentBuckets]
  );

  return (
    <div className="space-y-4">
      {/* Filtros de Gastos */}
      <div
        className="space-y-3 rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold">
            <Filter className="h-4 w-4" style={{ color: 'var(--primary)' }} />
            <span>Filtros do Gráfico de Gastos</span>
          </div>

          <div
            className="inline-flex rounded-lg border p-0.5 text-xs"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
          >
            <button
              type="button"
              onClick={() => setChartGranularity('monthly')}
              className="rounded-md px-2.5 py-1 font-semibold"
              style={{
                backgroundColor: chartGranularity === 'monthly' ? 'var(--primary)' : 'transparent',
                color: chartGranularity === 'monthly' ? '#FFFFFF' : 'var(--text-muted)',
              }}
            >
              Visão Mensal
            </button>
            <button
              type="button"
              onClick={() => setChartGranularity('annual')}
              className="rounded-md px-2.5 py-1 font-semibold"
              style={{
                backgroundColor: chartGranularity === 'annual' ? 'var(--primary)' : 'transparent',
                color: chartGranularity === 'annual' ? '#FFFFFF' : 'var(--text-muted)',
              }}
            >
              Visão Anual
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Período
            </label>
            <select
              value={periodPreset}
              onChange={(e) => setPeriodPreset(e.target.value as typeof periodPreset)}
              className="w-full rounded-xl border px-3 py-2 text-xs font-semibold outline-none"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              aria-label="Filtrar gastos por período"
            >
              <option value="all">Todo o período</option>
              <option value="30">Últimos 30 dias</option>
              <option value="90">Últimos 90 dias</option>
              <option value="180">Últimos 6 meses</option>
              <option value="365">Último ano (365 dias)</option>
              <option value="custom">Intervalo personalizado</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Setor
            </label>
            <select
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-xs font-semibold outline-none"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              aria-label="Filtrar gastos por setor"
            >
              <option value="">Todos os setores</option>
              {sectors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Tipo de Urgência
            </label>
            <select
              value={urgencyFilter}
              onChange={(e) => setUrgencyFilter(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-xs font-semibold outline-none"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              aria-label="Filtrar gastos por urgência"
            >
              <option value="">Todas as urgências</option>
              <option value="CRITICAL">Crítica (Vermelho)</option>
              <option value="HIGH">Alta (Laranja)</option>
              <option value="MEDIUM">Média (Amarelo)</option>
              <option value="LOW">Baixa (Verde)</option>
              <option value="NONE">Sem urgência (Cinza)</option>
            </select>
          </div>
        </div>

        {periodPreset === 'custom' && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Data inicial
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Data final
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              />
            </div>
          </div>
        )}
      </div>

      {loading || !data ? (
        <p className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Consolidando custos e gráficos...
        </p>
      ) : (
        <>
          {data.uninformedTicketsCount > 0 && (
            <div
              className="flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
              style={{
                backgroundColor: 'var(--primary-soft)',
                borderColor: 'var(--border)',
                color: 'var(--primary-soft-text)',
              }}
            >
              <Info className="h-4 w-4 shrink-0" />
              <span>
                <strong>{data.uninformedTicketsCount}</strong> atendimento(s) finalizado(s) sem valor
                informado foram desconsiderados nos gráficos, totais e médias abaixo.
              </span>
            </div>
          )}

          {/* KPIs */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div
              className="rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                <DollarSign className="h-3.5 w-3.5" style={{ color: 'var(--primary)' }} />
                <span>Total Gasto no Filtro</span>
              </div>
              <div className="mt-1 text-2xl font-bold">{formatBrl(data.totalCost)}</div>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {data.pricedTicketsCount} atendimento(s) com custo informado
              </span>
            </div>

            <div
              className="rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Custo Médio por Reparo
              </span>
              <div className="mt-1 text-2xl font-bold">
                {data.averageCost !== null ? formatBrl(data.averageCost) : '—'}
              </div>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Apenas sobre atendimentos com valor
              </span>
            </div>

            <div
              className="rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Equipamento com Maior Custo
              </span>
              <div className="mt-1 text-xl font-bold">
                {data.topEquipment ? formatBrl(data.topEquipment.totalCost) : '—'}
              </div>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {data.topEquipment
                  ? `${data.topEquipment.assetCode} · ${data.topEquipment.count} manutenção(ões)`
                  : 'Nenhum equipamento com custo no filtro'}
              </span>
            </div>
          </div>

          {/* Gráfico Temporal Mensal / Anual */}
          <div
            className="rounded-2xl border p-4"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4" style={{ color: 'var(--primary)' }} />
                <h2 className="text-sm font-bold">
                  Evolução de Gastos ({chartGranularity === 'monthly' ? 'Mensal' : 'Anual'})
                </h2>
              </div>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Valores em R$
              </span>
            </div>

            {timelineBuckets.length === 0 ? (
              <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Nenhum custo registrado para este recorte de filtros.
              </p>
            ) : (
              <div className="flex items-end gap-3 overflow-x-auto pt-4 pb-1">
                {timelineBuckets.map((bucket) => {
                  const pct = Math.max(Math.round((bucket.totalCost / maxTimelineCost) * 100), 8);
                  return (
                    <div
                      key={bucket.key}
                      className="flex min-w-[72px] flex-1 flex-col items-center gap-1.5 text-center"
                    >
                      <span className="text-[11px] font-bold" style={{ color: 'var(--text)' }}>
                        {formatBrl(bucket.totalCost)}
                      </span>
                      <div
                        className="flex h-32 w-full max-w-[44px] items-end overflow-hidden rounded-t-xl p-1"
                        style={{ backgroundColor: 'var(--bg)' }}
                      >
                        <div
                          className="w-full rounded-t-lg transition-all"
                          style={{
                            height: `${pct}%`,
                            backgroundColor: 'var(--primary)',
                          }}
                          title={`${bucket.label}: ${formatBrl(bucket.totalCost)} (${bucket.count}x)`}
                        />
                      </div>
                      <div>
                        <div className="text-xs font-semibold">{bucket.label}</div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {bucket.count}x
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Gráficos por Setor e Urgência */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div
              className="rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <h2 className="mb-3 text-sm font-bold">Gastos por Setor</h2>
              {data.bySector.length === 0 ? (
                <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Nenhum gasto informado por setor neste filtro.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.bySector.map((sec) => (
                    <div key={sec.name} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2 font-medium">
                        <span>
                          {sec.name}{' '}
                          <span style={{ color: 'var(--text-muted)' }}>
                            ({sec.count}x · média {formatBrl(sec.avgCost)})
                          </span>
                        </span>
                        <strong>{formatBrl(sec.totalCost)}</strong>
                      </div>
                      <div
                        className="h-2.5 overflow-hidden rounded-full"
                        style={{ backgroundColor: 'var(--bg)' }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${(sec.totalCost / maxSectorCost) * 100}%`,
                            backgroundColor: 'var(--primary)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div
              className="rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <h2 className="mb-3 text-sm font-bold">Gastos por Tipo de Urgência</h2>
              <div className="space-y-2.5">
                {data.byUrgency.map((urg) => (
                  <div key={urg.level} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2 font-medium">
                      <span>
                        {urg.label}{' '}
                        <span style={{ color: 'var(--text-muted)' }}>
                          {urg.count > 0 && urg.avgCost !== null
                            ? `(${urg.count}x · média ${formatBrl(urg.avgCost)})`
                            : '(sem valores)'}
                        </span>
                      </span>
                      <strong>{urg.count > 0 ? formatBrl(urg.totalCost) : '—'}</strong>
                    </div>
                    <div
                      className="h-2.5 overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--bg)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: urg.count > 0 ? `${(urg.totalCost / maxUrgencyCost) * 100}%` : '0%',
                          backgroundColor: URGENCY_COLORS[urg.level] ?? 'var(--primary)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Custo de Manutenção por Equipamento (Mensal ou Anual) */}
          <div
            className="space-y-4 rounded-2xl border p-4"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2">
                <Laptop className="h-4 w-4 shrink-0" style={{ color: 'var(--primary)' }} />
                <div>
                  <h2 className="text-sm font-bold">
                    Custo de Manutenção por Equipamento (Mensal / Anual)
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Selecione um equipamento para acompanhar os gastos mês a mês ou ano a ano.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedEquipmentId}
                  onChange={(e) => {
                    setSelectedEquipmentId(e.target.value);
                    setEqYearFilter('all');
                  }}
                  className="rounded-xl border px-3 py-2 text-xs font-semibold outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  aria-label="Selecionar equipamento para consulta de custos"
                >
                  <option value="all">Todos os equipamentos</option>
                  {data.equipmentsCatalog.map((eq) => (
                    <option key={eq.id} value={eq.id}>
                      {eq.assetCode} — {eq.type} ({formatBrl(eq.totalCost)})
                    </option>
                  ))}
                </select>

                <div
                  className="inline-flex rounded-lg border p-0.5 text-xs"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
                >
                  <button
                    type="button"
                    onClick={() => setEqPeriodMode('monthly')}
                    className="rounded-md px-2.5 py-1 font-semibold"
                    style={{
                      backgroundColor: eqPeriodMode === 'monthly' ? 'var(--primary)' : 'transparent',
                      color: eqPeriodMode === 'monthly' ? '#FFFFFF' : 'var(--text-muted)',
                    }}
                  >
                    Mensal
                  </button>
                  <button
                    type="button"
                    onClick={() => setEqPeriodMode('annual')}
                    className="rounded-md px-2.5 py-1 font-semibold"
                    style={{
                      backgroundColor: eqPeriodMode === 'annual' ? 'var(--primary)' : 'transparent',
                      color: eqPeriodMode === 'annual' ? '#FFFFFF' : 'var(--text-muted)',
                    }}
                  >
                    Anual
                  </button>
                </div>

                {selectedEquipment && eqPeriodMode === 'monthly' && eqAvailableYears.length > 1 && (
                  <select
                    value={eqYearFilter}
                    onChange={(e) => setEqYearFilter(e.target.value)}
                    className="rounded-xl border px-2.5 py-2 text-xs font-semibold outline-none"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                    aria-label="Filtrar ano do equipamento"
                  >
                    <option value="all">Todos os anos</option>
                    {eqAvailableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {selectedEquipment ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
                  <div
                    className="rounded-xl border p-3"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  >
                    <span className="block" style={{ color: 'var(--text-muted)' }}>
                      Equipamento selecionado
                    </span>
                    <strong>
                      {selectedEquipment.assetCode} · {selectedEquipment.model}
                    </strong>
                  </div>
                  <div
                    className="rounded-xl border p-3"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  >
                    <span className="block" style={{ color: 'var(--text-muted)' }}>
                      Total histórico com valor
                    </span>
                    <strong>
                      {selectedEquipment.pricedCount > 0
                        ? formatBrl(selectedEquipment.totalCost)
                        : '—'}
                    </strong>
                  </div>
                  <div
                    className="rounded-xl border p-3"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  >
                    <span className="block" style={{ color: 'var(--text-muted)' }}>
                      Média por manutenção
                    </span>
                    <strong>
                      {selectedEquipment.avgCost !== null
                        ? formatBrl(selectedEquipment.avgCost)
                        : '—'}
                    </strong>
                  </div>
                </div>

                {selectedEquipmentBuckets.length === 0 ? (
                  <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Nenhum custo de manutenção informado para {selectedEquipment.assetCode}.
                  </p>
                ) : (
                  <div className="flex items-end gap-3 overflow-x-auto pt-3 pb-1">
                    {selectedEquipmentBuckets.map((b) => {
                      const pct = Math.max(Math.round((b.totalCost / maxEqBucketCost) * 100), 8);
                      return (
                        <div
                          key={b.key}
                          className="flex min-w-[72px] flex-1 flex-col items-center gap-1.5 text-center"
                        >
                          <span className="text-[11px] font-bold">{formatBrl(b.totalCost)}</span>
                          <div
                            className="flex h-28 w-full max-w-[40px] items-end overflow-hidden rounded-t-xl p-1"
                            style={{ backgroundColor: 'var(--bg)' }}
                          >
                            <div
                              className="w-full rounded-t-lg"
                              style={{ height: `${pct}%`, backgroundColor: 'var(--primary)' }}
                            />
                          </div>
                          <div>
                            <div className="text-xs font-semibold">{b.label}</div>
                            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {b.count}x
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {data.equipmentsCatalog.map((eq) => {
                  const buckets = eqPeriodMode === 'monthly' ? eq.monthly : eq.annual;
                  return (
                    <button
                      key={eq.id}
                      type="button"
                      onClick={() => setSelectedEquipmentId(String(eq.id))}
                      className="flex w-full flex-col justify-between gap-2 rounded-xl border p-3 text-left text-xs transition-colors sm:flex-row sm:items-center"
                      style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div>
                          <span className="font-mono-code font-bold">{eq.assetCode}</span>
                          <span className="mx-1.5">·</span>
                          <span className="font-semibold">
                            {eq.type} · {eq.model}
                          </span>
                          <span className="ml-1.5" style={{ color: 'var(--text-muted)' }}>
                            ({eq.sectorName})
                          </span>
                        </div>
                        {buckets.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {buckets.map((b) => (
                              <span
                                key={b.key}
                                className="rounded-md border px-2 py-0.5 text-[11px]"
                                style={{
                                  backgroundColor: 'var(--surface)',
                                  borderColor: 'var(--border)',
                                }}
                              >
                                {b.label}: <strong>{formatBrl(b.totalCost)}</strong>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <div style={{ color: 'var(--text-muted)' }}>
                            Sem custos informados
                          </div>
                        )}
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="text-sm font-bold">
                          {eq.pricedCount > 0 ? formatBrl(eq.totalCost) : '—'}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {eq.pricedCount > 0
                            ? `${eq.pricedCount}x · média ${formatBrl(eq.avgCost ?? 0)}`
                            : 'Sem registros com valor'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tabela de Custos da Empresa */}
          <div
            className="rounded-2xl border p-4"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">Tabela de Custos de Manutenção da Empresa</h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Registros com valor informado dentro dos filtros selecionados.
                </p>
              </div>
              <strong className="text-sm" style={{ color: 'var(--primary)' }}>
                Total: {formatBrl(data.totalCost)}
              </strong>
            </div>

            {data.records.length === 0 ? (
              <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Nenhum chamado com custo informado encontrado neste filtro.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                      <th className="py-2 pr-3 font-semibold">Protocolo</th>
                      <th className="py-2 pr-3 font-semibold">Data</th>
                      <th className="py-2 pr-3 font-semibold">Chamado</th>
                      <th className="py-2 pr-3 font-semibold">Equipamento</th>
                      <th className="py-2 pr-3 font-semibold">Setor</th>
                      <th className="py-2 pr-3 font-semibold">Urgência</th>
                      <th className="py-2 pr-3 font-semibold">Técnico</th>
                      <th className="py-2 text-right font-semibold">Custo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.records.map((rec) => (
                      <tr key={rec.id} className="border-b" style={{ borderColor: 'var(--border)' }}>
                        <td className="font-mono-code py-2.5 pr-3 font-semibold">#{rec.protocol}</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          {new Date(rec.date).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="py-2.5 pr-3 font-medium">{rec.title}</td>
                        <td className="font-mono-code py-2.5 pr-3 whitespace-nowrap">
                          {rec.equipmentAssetCode ?? '—'}
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">{rec.sectorName}</td>
                        <td className="py-2.5 pr-3">
                          <UrgencyBadge level={rec.urgency} />
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">{rec.technicianName ?? '—'}</td>
                        <td className="py-2.5 text-right font-bold whitespace-nowrap">
                          {formatBrl(rec.maintenanceCost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
