import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '../stores/authStore';
import { AdminUsersPanel } from './AdminUsersPanel';
import { KnowledgeBaseView } from './KnowledgeBaseView';
import { MaintenanceCostPanel } from './MaintenanceCostPanel';

type ReportTab =
  | 'overview'
  | 'costs'
  | 'equipments'
  | 'team'
  | 'reports'
  | 'knowledge'
  | 'admin';

interface SummaryData {
  periodDays: number;
  totalTickets: number;
  statusBreakdown: { closed: number; pending: number; canceled: number };
  avgResolutionMinutes: number;
  avgResolutionFormatted: string;
  triageStats: { resolvedAtTriage: number; totalTriages: number; retentionRate: number };
  slaStats: {
    met: number;
    breached: number;
    atRisk: number;
    onTrack: number;
    complianceRate: number;
  };
  costStats?: {
    totalCost: number;
    averageCost: number | null;
    pricedCount: number;
    uninformedCount: number;
  };
  bySector: Array<{ name: string; count: number }>;
  byUrgency: Array<{ level: string; label: string; count: number }>;
  byEquipment: Array<{ assetCode: string; model: string; sector: string; count: number }>;
  byTechnician: Array<{ name: string; total: number; closed: number }>;
  preventiveAlerts: Array<{
    id: number;
    incidentCount: number;
    reason: string;
    status: string;
    createdAt: string;
    equipment: { assetCode: string; type: string; model: string; sector: { name: string } };
  }>;
}

interface WidgetPrefs {
  kpis: boolean;
  costs: boolean;
  alerts: boolean;
  bySector: boolean;
  byUrgency: boolean;
  byEquipment: boolean;
  byTechnician: boolean;
}

const PREFS_KEY = 'ti-conect:manager-widgets';

const DEFAULT_PREFS: WidgetPrefs = {
  kpis: true,
  costs: true,
  alerts: true,
  bySector: true,
  byUrgency: true,
  byEquipment: true,
  byTechnician: true,
};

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

function loadPrefs(): WidgetPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

export function ManagementDashboard() {
  const { token, user } = useAuthStore();
  const [days, setDays] = useState(30);
  const [tab, setTab] = useState<ReportTab>('overview');
  const [data, setData] = useState<SummaryData | null>(null);
  const [loading, setLoading] = useState(true);

  const [prefs, setPrefs] = useState<WidgetPrefs>(loadPrefs);
  const [showCustomize, setShowCustomize] = useState(false);
  const customizeRef = useRef<HTMLDivElement>(null);

  const canManage = Boolean(user && ['SUPERVISOR', 'ADMIN'].includes(user.role));

  useEffect(() => {
    if (!showCustomize) return;
    function handleOutside(e: MouseEvent) {
      if (customizeRef.current && !customizeRef.current.contains(e.target as Node)) {
        setShowCustomize(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setShowCustomize(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showCustomize]);

  function togglePref(key: keyof WidgetPrefs) {
    setPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      return next;
    });
  }

  async function loadSummary(selectedDays = days) {
    if (!token || !canManage) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/reports/summary?days=${selectedDays}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Erro ao carregar relatórios.');
      setData(json);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar painel gerencial.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (canManage) {
      loadSummary(days);
    }
  }, [days, token, canManage]);

  if (!canManage) {
    return (
      <section
        className="rounded-2xl border p-6 text-center text-sm"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--text-muted)',
        }}
      >
        O painel de gestão é restrito a Supervisores e Gestores.
      </section>
    );
  }

  async function handleExportCsv() {
    if (!token) return;
    try {
      const res = await fetch(`/api/reports/export.csv?days=${days}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Falha ao exportar CSV.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ti-conect-relatorio-${days}d.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Relatório CSV exportado!');
    } catch {
      toast.error('Não foi possível exportar o CSV.');
    }
  }

  async function updateAlertStatus(alertId: number, status: 'ACKNOWLEDGED' | 'RESOLVED') {
    if (!token) return;
    try {
      const res = await fetch(`/api/alerts/${alertId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Erro ao atualizar alerta.');
      toast.success('Alerta preventivo atualizado.');
      loadSummary(days);
    } catch {
      toast.error('Erro ao atualizar alerta.');
    }
  }

  const openAlerts = data?.preventiveAlerts.filter((a) => a.status !== 'RESOLVED') ?? [];
  const maxSector = Math.max(...(data?.bySector.map((s) => s.count) ?? [1]), 1);
  const maxUrgency = Math.max(...(data?.byUrgency.map((u) => u.count) ?? [1]), 1);

  return (
    <section className="space-y-4">
      {/* Header + Controls */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Painel Gerencial de TI</h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Indicadores personalizáveis, gráficos de custos, manutenção preventiva e relatórios.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-xl border px-3 py-2 text-xs font-semibold outline-none"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            aria-label="Período do relatório"
          >
            <option value={7}>Últimos 7 dias</option>
            <option value={30}>Últimos 30 dias</option>
            <option value={90}>Últimos 90 dias</option>
            <option value={365}>Último ano</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-transform active:scale-95"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar CSV</span>
          </button>

          <div ref={customizeRef} className="relative">
            <button
              type="button"
              onClick={() => setShowCustomize((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-white transition-transform active:scale-95"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Personalizar Painel</span>
            </button>

            {showCustomize && (
              <div
                className="absolute top-11 right-0 z-30 w-64 rounded-2xl border p-3.5 shadow-lg"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <p className="mb-2 text-xs font-bold">Widgets Visíveis</p>
                <div className="space-y-2 text-xs">
                  {(
                    [
                      ['kpis', 'KPIs Principais'],
                      ['costs', 'Resumo de Custos'],
                      ['alerts', 'Alertas Preventivos'],
                      ['bySector', 'Chamados por Setor'],
                      ['byUrgency', 'Chamados por Urgência'],
                      ['byEquipment', 'Ranking de Equipamentos'],
                      ['byTechnician', 'Desempenho por Técnico'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={prefs[key]}
                        onChange={() => togglePref(key)}
                        className="h-4 w-4 accent-[var(--primary)]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Data-type Tabs */}
      <div
        className="flex gap-1 overflow-x-auto border-b"
        style={{ borderColor: 'var(--border)' }}
      >
        {(
          [
            ['overview', 'Visão Geral'],
            ['costs', 'Custos & Gastos'],
            ['equipments', `Equipamentos & Preventiva (${openAlerts.length})`],
            ['team', 'Equipe & Turnos'],
            ['reports', '8 Relatórios'],
            ['knowledge', 'Base de Conhecimento'],
            ['admin', 'Usuários & Setores'],
          ] as const
        ).map(([id, label]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className="whitespace-nowrap px-3.5 py-2.5 text-xs font-semibold"
              style={{
                color: active ? 'var(--primary)' : 'var(--text-muted)',
                borderBottom: active ? '2px solid var(--primary)' : '2px solid transparent',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {tab === 'admin' ? (
        <AdminUsersPanel />
      ) : tab === 'knowledge' ? (
        <KnowledgeBaseView />
      ) : tab === 'costs' ? (
        <MaintenanceCostPanel />
      ) : loading || !data ? (
        <p className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Consolidando indicadores...
        </p>
      ) : (
        <>
          {tab === 'overview' && (
            <div className="space-y-4">
              {prefs.alerts && openAlerts.length > 0 && (
                <div
                  className="flex flex-col justify-between gap-2 rounded-2xl border p-3.5 text-xs sm:flex-row sm:items-center"
                  style={{
                    backgroundColor: 'var(--urg-high-bg)',
                    borderColor: 'var(--urg-high)',
                    color: 'var(--urg-high-text)',
                  }}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      Alerta de Manutenção Preventiva: {openAlerts.length} equipamento(s) atingiram
                      5+ chamados em 30 dias ({openAlerts[0].equipment.assetCode}).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('equipments')}
                    className="underline font-bold"
                  >
                    Ver alertas
                  </button>
                </div>
              )}

              {prefs.kpis && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                  <div
                    className="rounded-2xl border p-4"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Chamados ({days}d)
                    </span>
                    <div className="mt-1 text-2xl font-bold">{data.totalTickets}</div>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {data.statusBreakdown.pending} pendentes · {data.statusBreakdown.closed}{' '}
                      finalizados
                    </span>
                  </div>

                  <div
                    className="rounded-2xl border p-4"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Conformidade de SLA
                    </span>
                    <div className="mt-1 text-2xl font-bold">{data.slaStats.complianceRate}%</div>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {data.slaStats.met} cumprido · {data.slaStats.breached} vencido ·{' '}
                      {data.slaStats.atRisk} em risco
                    </span>
                  </div>

                  <div
                    className="rounded-2xl border p-4"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Tempo Médio (MTTR)
                    </span>
                    <div className="mt-1 text-2xl font-bold">{data.avgResolutionFormatted}</div>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Média dos finalizados
                    </span>
                  </div>

                  <div
                    className="rounded-2xl border p-4"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Evitados na Triagem
                    </span>
                    <div className="mt-1 text-2xl font-bold">{data.triageStats.retentionRate}%</div>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {data.triageStats.resolvedAtTriage} de {data.triageStats.totalTriages} triagens
                    </span>
                  </div>

                  <div
                    className="rounded-2xl border p-4"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Alertas Preventivos
                    </span>
                    <div className="mt-1 text-2xl font-bold">{openAlerts.length}</div>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Ativos para revisão
                    </span>
                  </div>

                  {prefs.costs && (
                    <button
                      type="button"
                      onClick={() => setTab('costs')}
                      className="rounded-2xl border p-4 text-left transition-colors"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                    >
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        Custo de Manutenção ({days}d)
                      </span>
                      <div className="mt-1 text-2xl font-bold">
                        {data.costStats && data.costStats.pricedCount > 0
                          ? formatBrl(data.costStats.totalCost)
                          : '—'}
                      </div>
                      <span className="text-[11px]" style={{ color: 'var(--primary)' }}>
                        {data.costStats?.pricedCount ?? 0} com valor · Ver gráficos
                      </span>
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {prefs.bySector && (
                  <div
                    className="rounded-2xl border p-4"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <h2 className="mb-3 text-sm font-bold">Chamados por Setor</h2>
                    <div className="space-y-2.5">
                      {data.bySector.map((s) => (
                        <div key={s.name} className="space-y-1 text-xs">
                          <div className="flex justify-between font-medium">
                            <span>{s.name}</span>
                            <strong>{s.count}</strong>
                          </div>
                          <div
                            className="h-2.5 overflow-hidden rounded-full"
                            style={{ backgroundColor: 'var(--bg)' }}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${(s.count / maxSector) * 100}%`,
                                backgroundColor: 'var(--primary)',
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {prefs.byUrgency && (
                  <div
                    className="rounded-2xl border p-4"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <h2 className="mb-3 text-sm font-bold">Chamados por Urgência (5 cores)</h2>
                    <div className="space-y-2.5">
                      {data.byUrgency.map((u) => (
                        <div key={u.level} className="space-y-1 text-xs">
                          <div className="flex justify-between font-medium">
                            <span>{u.label}</span>
                            <strong>{u.count}</strong>
                          </div>
                          <div
                            className="h-2.5 overflow-hidden rounded-full"
                            style={{ backgroundColor: 'var(--bg)' }}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${(u.count / maxUrgency) * 100}%`,
                                backgroundColor: URGENCY_COLORS[u.level],
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'equipments' && (
            <div className="space-y-4">
              <div
                className="rounded-2xl border p-4"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <h2 className="mb-3 text-sm font-bold">Alertas de Manutenção Preventiva</h2>
                {data.preventiveAlerts.length === 0 ? (
                  <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>
                    Nenhum equipamento atingiu o limite de 5 chamados em 30 dias no momento.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.preventiveAlerts.map((a) => (
                      <div
                        key={a.id}
                        className="flex flex-col justify-between gap-2 rounded-xl border p-3 sm:flex-row sm:items-center"
                        style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                      >
                        <div>
                          <div className="font-mono-code text-xs font-bold">
                            {a.equipment.assetCode} · {a.equipment.sector.name}
                          </div>
                          <p className="text-xs font-semibold">{a.reason}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {a.status === 'RESOLVED' ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold"
                              style={{
                                backgroundColor: 'var(--urg-low-bg)',
                                color: 'var(--urg-low-text)',
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Resolvido
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => updateAlertStatus(a.id, 'ACKNOWLEDGED')}
                                className="rounded-lg border px-2.5 py-1 text-xs font-semibold"
                                style={{ borderColor: 'var(--border)' }}
                              >
                                Em análise
                              </button>
                              <button
                                type="button"
                                onClick={() => updateAlertStatus(a.id, 'RESOLVED')}
                                className="rounded-lg px-2.5 py-1 text-xs font-semibold text-white"
                                style={{ backgroundColor: 'var(--primary)' }}
                              >
                                Marcar Resolvido
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {prefs.byEquipment && (
                <div
                  className="rounded-2xl border p-4"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  <h2 className="mb-3 text-sm font-bold">Equipamentos com Maior Número de Falhas</h2>
                  <div className="space-y-2">
                    {data.byEquipment.map((eq) => (
                      <div
                        key={eq.assetCode}
                        className="flex items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                        style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                      >
                        <div className="min-w-0 flex-1 break-words">
                          <span className="font-mono-code font-bold">{eq.assetCode}</span>
                          <span className="mx-1.5">·</span>
                          <span>{eq.model}</span>
                          <div style={{ color: 'var(--text-muted)' }}>Setor: {eq.sector}</div>
                        </div>
                        <strong className="shrink-0 text-sm">{eq.count} chamado(s)</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'team' && prefs.byTechnician && (
            <div
              className="rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <h2 className="mb-3 text-sm font-bold">Chamados por Técnico Responsável</h2>
              <div className="space-y-2.5">
                {data.byTechnician.map((tech) => (
                  <div
                    key={tech.name}
                    className="flex items-center justify-between rounded-xl border p-3 text-xs"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  >
                    <strong className="text-sm">{tech.name}</strong>
                    <div className="text-right">
                      <div className="font-semibold">{tech.total} atribuído(s)</div>
                      <div style={{ color: 'var(--text-muted)' }}>{tech.closed} finalizado(s)</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'reports' && (
            <div
              className="rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <h2 className="mb-2 text-sm font-bold">Resumo dos 8 Relatórios Gerenciais</h2>
              <p className="mb-4 text-xs" style={{ color: 'var(--text-muted)' }}>
                Todos os indicadores previstos no escopo do TI Conect consolidados para o período de{' '}
                <strong>{days} dias</strong>.
              </p>
              <ol className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                <li className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}>
                  <strong>1. Chamados por período:</strong> {data.totalTickets} registrados em {days}d
                </li>
                <li className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}>
                  <strong>2. Chamados por setor:</strong> {data.bySector.length} setor(es) com demanda
                </li>
                <li className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}>
                  <strong>3. Chamados por equipamento:</strong> {data.byEquipment.length} ativo(s) vinculados
                </li>
                <li className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}>
                  <strong>4. Por nível de urgência:</strong> {data.byUrgency[0]?.count ?? 0} crítico(s),{' '}
                  {data.byUrgency[1]?.count ?? 0} alto(s)
                </li>
                <li className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}>
                  <strong>5. Por técnico responsável:</strong> {data.byTechnician.length} fila(s) ativa(s)
                </li>
                <li className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}>
                  <strong>6. Equipamento com mais falhas:</strong>{' '}
                  {data.byEquipment[0]
                    ? `${data.byEquipment[0].assetCode} (${data.byEquipment[0].count})`
                    : '—'}
                </li>
                <li className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}>
                  <strong>7. Tempo médio de atendimento:</strong> {data.avgResolutionFormatted}
                </li>
                <li className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}>
                  <strong>8. Finalizadas vs. Pendentes:</strong> {data.statusBreakdown.closed} finalizadas ·{' '}
                  {data.statusBreakdown.pending} pendentes · {data.statusBreakdown.canceled} canceladas
                </li>
              </ol>
            </div>
          )}
        </>
      )}
    </section>
  );
}
