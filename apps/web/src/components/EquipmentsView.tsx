import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, History, Plus, Power, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '../stores/authStore';
import { UrgencyBadge } from './UrgencyBadge';

interface EquipmentItem {
  id: number;
  assetCode: string;
  type: string;
  model: string;
  status: 'ACTIVE' | 'MAINTENANCE' | 'RETIRED' | string;
  sector: { id: number; name: string };
  totalTickets: number;
  ticketsLast30d: number;
  needsPreventive: boolean;
  totalMaintenanceCost?: number;
  pricedTicketsCount?: number;
}

interface PeriodCostBucket {
  key: string;
  label: string;
  year: string;
  totalCost: number;
  count: number;
  avgCost: number;
}

interface EquipmentHistoryData {
  id: number;
  assetCode: string;
  type: string;
  model: string;
  status: string;
  sector: { name: string };
  ticketsLast30d: number;
  needsPreventive: boolean;
  costSummary?: {
    totalCost: number;
    averageCost: number | null;
    pricedCount: number;
    uninformedCount: number;
    monthly: PeriodCostBucket[];
    annual: PeriodCostBucket[];
  };
  tickets: Array<{
    id: number;
    protocol: string;
    title: string;
    urgency: string;
    status: string;
    maintenanceCost: number | null;
    createdAt: string;
    requester: { name: string };
  }>;
}

const EQ_STATUS: Record<string, string> = {
  ACTIVE: 'Ativo',
  MAINTENANCE: 'Em manutenção',
  RETIRED: 'Desativado',
};

const EQ_STATUS_STYLES: Record<string, { bg: string; color: string }> = {
  ACTIVE: { bg: 'var(--urg-low-bg)', color: 'var(--urg-low-text)' },
  MAINTENANCE: { bg: 'var(--urg-medium-bg)', color: 'var(--urg-medium-text)' },
  RETIRED: { bg: 'var(--urg-none-bg)', color: 'var(--urg-none-text)' },
};

function formatBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

export function EquipmentsView() {
  const { token, user } = useAuthStore();
  const [equipments, setEquipments] = useState<EquipmentItem[]>([]);
  const [sectors, setSectors] = useState<Array<{ id: number; name: string }>>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'MAINTENANCE' | 'RETIRED'>('ALL');
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [assetCode, setAssetCode] = useState('');
  const [type, setType] = useState('Desktop');
  const [model, setModel] = useState('');
  const [sectorId, setSectorId] = useState('');
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const [historyData, setHistoryData] = useState<EquipmentHistoryData | null>(null);
  const [historyPeriodMode, setHistoryPeriodMode] = useState<'monthly' | 'annual'>('monthly');

  const canManage = Boolean(user && ['SUPERVISOR', 'ADMIN'].includes(user.role));

  useEffect(() => {
    if (!historyData) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setHistoryData(null);
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [historyData]);

  async function loadData(query = '') {
    if (!token || !canManage) return;
    setLoading(true);
    try {
      const [eqRes, secRes] = await Promise.all([
        fetch(`/api/equipments${query ? `?q=${encodeURIComponent(query)}` : ''}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/sectors', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const eqData = await eqRes.json();
      const secData = await secRes.json();
      if (Array.isArray(eqData)) setEquipments(eqData);
      if (Array.isArray(secData)) {
        setSectors(secData);
        if (!sectorId && secData[0]) setSectorId(String(secData[0].id));
      }
    } catch {
      toast.error('Erro ao carregar equipamentos.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (canManage) {
      loadData();
    }
  }, [token, canManage]);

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
        O painel de equipamentos é restrito a Supervisores e Gestores.
      </section>
    );
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      const res = await fetch('/api/equipments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          assetCode,
          type,
          model,
          sectorId: Number(sectorId),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao cadastrar equipamento.');

      toast.success(`Equipamento ${data.assetCode} cadastrado!`);
      setAssetCode('');
      setModel('');
      setShowForm(false);
      loadData(search);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao cadastrar.');
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateStatus(
    eqId: number,
    nextStatus: 'ACTIVE' | 'MAINTENANCE' | 'RETIRED'
  ) {
    if (!token) return;
    setUpdatingId(eqId);
    try {
      const res = await fetch(`/api/equipments/${eqId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao atualizar equipamento.');
      toast.success(
        `Equipamento ${data.assetCode} atualizado para "${EQ_STATUS[data.status] ?? data.status}".`
      );
      await loadData(search);
      if (historyData?.id === eqId) {
        openHistory(eqId);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar status.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function openHistory(id: number) {
    if (!token) return;
    try {
      const res = await fetch(`/api/equipments/${id}/history`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao carregar histórico.');
      setHistoryData(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar histórico.');
    }
  }

  const visibleEquipments = equipments.filter((eq) =>
    statusFilter === 'ALL' ? true : eq.status === statusFilter
  );

  const historyBuckets =
    historyPeriodMode === 'monthly'
      ? (historyData?.costSummary?.monthly ?? [])
      : (historyData?.costSummary?.annual ?? []);

  return (
    <section className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Equipamentos</h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Cadastro por ID único, ativação/desativação, histórico e custos de manutenção.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] sm:w-auto"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          <Plus className="h-4 w-4" />
          <span>{showForm ? 'Fechar formulário' : 'Cadastrar Equipamento'}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 rounded-2xl border p-4 sm:grid-cols-2"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">ID Único (ex: CPU-015)</label>
            <input
              required
              autoCapitalize="characters"
              placeholder="CPU-015"
              value={assetCode}
              onChange={(e) => setAssetCode(e.target.value.toUpperCase())}
              className="font-mono-code w-full rounded-xl border px-3 py-2.5 outline-none"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Tipo</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full rounded-xl border px-3 py-2.5 outline-none"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
            >
              <option value="Desktop">Desktop</option>
              <option value="Notebook">Notebook</option>
              <option value="Impressora">Impressora</option>
              <option value="Monitor">Monitor</option>
              <option value="Servidor">Servidor</option>
              <option value="Roteador">Roteador</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Modelo</label>
            <input
              required
              placeholder="Ex: Dell OptiPlex 3090"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full rounded-xl border px-3 py-2.5 outline-none"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Setor</label>
            <select
              value={sectorId}
              onChange={(e) => setSectorId(e.target.value)}
              className="w-full rounded-xl border px-3 py-2.5 outline-none"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
            >
              {sectors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl px-4 py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60 sm:w-auto"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              {saving ? 'Salvando...' : 'Salvar Equipamento'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="search"
            placeholder="Buscar por ID (ex: IMP-002), modelo ou setor..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              loadData(e.target.value);
            }}
            className="w-full rounded-xl border py-3 pr-3.5 pl-10 outline-none"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="rounded-xl border px-3 py-3 text-sm outline-none"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          aria-label="Filtrar equipamentos por status"
        >
          <option value="ALL">Todos os status</option>
          <option value="ACTIVE">Ativos</option>
          <option value="MAINTENANCE">Em manutenção</option>
          <option value="RETIRED">Desativados</option>
        </select>
      </div>

      {loading ? (
        <p className="py-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Carregando equipamentos...
        </p>
      ) : visibleEquipments.length === 0 ? (
        <p className="py-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Nenhum equipamento encontrado para os filtros atuais.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {visibleEquipments.map((eq) => {
            const stStyle = EQ_STATUS_STYLES[eq.status] ?? EQ_STATUS_STYLES.ACTIVE;
            const isRetired = eq.status === 'RETIRED';
            return (
              <article
                key={eq.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  opacity: isRetired ? 0.78 : 1,
                }}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-code break-all text-sm font-bold">{eq.assetCode}</span>
                    <span
                      className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                      style={{
                        backgroundColor: stStyle.bg,
                        color: stStyle.color,
                      }}
                    >
                      {EQ_STATUS[eq.status] ?? eq.status}
                    </span>
                  </div>
                  <p className="break-words text-sm font-semibold">
                    {eq.type} · {eq.model}
                  </p>
                  <p className="break-words text-xs" style={{ color: 'var(--text-muted)' }}>
                    Setor: {eq.sector.name} · {eq.totalTickets} chamado(s) no total ({eq.ticketsLast30d}{' '}
                    nos últimos 30d)
                  </p>
                  {(eq.pricedTicketsCount ?? 0) > 0 && (
                    <p className="text-xs font-semibold" style={{ color: 'var(--primary)' }}>
                      Custo acumulado: {formatBrl(eq.totalMaintenanceCost ?? 0)} ({eq.pricedTicketsCount}{' '}
                      com valor)
                    </p>
                  )}
                  {eq.needsPreventive && (
                    <div
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--urg-high-bg)',
                        color: 'var(--urg-high-text)',
                      }}
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Alerta preventivo (5+ em 30 dias)
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openHistory(eq.id)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-transform active:scale-95"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <History className="h-3.5 w-3.5" />
                    Histórico
                  </button>

                  <select
                    aria-label={`Status de ${eq.assetCode}`}
                    disabled={updatingId === eq.id}
                    value={eq.status}
                    onChange={(e) =>
                      handleUpdateStatus(
                        eq.id,
                        e.target.value as 'ACTIVE' | 'MAINTENANCE' | 'RETIRED'
                      )
                    }
                    className="rounded-xl border px-2.5 py-2 text-xs font-semibold outline-none disabled:opacity-50"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  >
                    <option value="ACTIVE">Ativo</option>
                    <option value="MAINTENANCE">Em manutenção</option>
                    <option value="RETIRED">Desativado</option>
                  </select>

                  <button
                    type="button"
                    disabled={updatingId === eq.id}
                    onClick={() =>
                      handleUpdateStatus(eq.id, isRetired ? 'ACTIVE' : 'RETIRED')
                    }
                    className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-transform active:scale-95 disabled:opacity-50"
                    style={{
                      backgroundColor: isRetired ? 'var(--urg-low-bg)' : 'var(--bg)',
                      borderColor: isRetired ? 'var(--urg-low)' : 'var(--border)',
                      color: isRetired ? 'var(--urg-low-text)' : 'var(--urg-critical-text)',
                    }}
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{isRetired ? 'Ativar' : 'Desativar'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {historyData && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHistoryData(null);
          }}
        >
          <div
            className="safe-bottom max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border p-5 sm:rounded-2xl"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="font-mono-code text-xs font-bold" style={{ color: 'var(--primary)' }}>
                  {historyData.assetCode} · {EQ_STATUS[historyData.status] ?? historyData.status}
                </div>
                <h2 className="text-base font-bold">
                  {historyData.type} · {historyData.model}
                </h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Setor: {historyData.sector.name} · {historyData.ticketsLast30d} chamado(s) em 30 dias
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryData(null)}
                className="rounded-lg border p-1.5"
                style={{ borderColor: 'var(--border)' }}
                aria-label="Fechar histórico"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {historyData.costSummary && (
              <div
                className="mb-4 space-y-3 rounded-xl border p-3.5"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold">Custos de Manutenção</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {historyData.costSummary.pricedCount} atendimento(s) com valor informado
                      {historyData.costSummary.uninformedCount > 0
                        ? ` · ${historyData.costSummary.uninformedCount} sem valor (ignorado)`
                        : ''}
                    </div>
                  </div>
                  <div className="inline-flex rounded-lg border p-0.5 text-xs" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                    <button
                      type="button"
                      onClick={() => setHistoryPeriodMode('monthly')}
                      className="rounded-md px-2.5 py-1 font-semibold"
                      style={{
                        backgroundColor: historyPeriodMode === 'monthly' ? 'var(--primary)' : 'transparent',
                        color: historyPeriodMode === 'monthly' ? '#FFFFFF' : 'var(--text-muted)',
                      }}
                    >
                      Mensal
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryPeriodMode('annual')}
                      className="rounded-md px-2.5 py-1 font-semibold"
                      style={{
                        backgroundColor: historyPeriodMode === 'annual' ? 'var(--primary)' : 'transparent',
                        color: historyPeriodMode === 'annual' ? '#FFFFFF' : 'var(--text-muted)',
                      }}
                    >
                      Anual
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div
                    className="rounded-lg border p-2.5"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <span className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Total acumulado
                    </span>
                    <strong className="text-sm">
                      {historyData.costSummary.pricedCount > 0
                        ? formatBrl(historyData.costSummary.totalCost)
                        : '—'}
                    </strong>
                  </div>
                  <div
                    className="rounded-lg border p-2.5"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <span className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Média por reparo
                    </span>
                    <strong className="text-sm">
                      {historyData.costSummary.averageCost !== null
                        ? formatBrl(historyData.costSummary.averageCost)
                        : '—'}
                    </strong>
                  </div>
                </div>

                {historyBuckets.length > 0 && (
                  <div className="space-y-1.5 text-xs">
                    {historyBuckets.map((b) => (
                      <div
                        key={b.key}
                        className="flex items-center justify-between rounded-lg border px-2.5 py-1.5"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                      >
                        <span className="font-medium">
                          {b.label}{' '}
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            ({b.count}x)
                          </span>
                        </span>
                        <strong>{formatBrl(b.totalCost)}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {historyData.tickets.length === 0 ? (
              <p className="py-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                Nenhum chamado registrado para este equipamento.
              </p>
            ) : (
              <div className="space-y-2.5">
                {historyData.tickets.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl border p-3"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-mono-code text-xs font-semibold">#{t.protocol}</span>
                      <div className="flex items-center gap-1.5">
                        {t.maintenanceCost !== null && t.maintenanceCost !== undefined && (
                          <span
                            className="rounded-md px-2 py-0.5 text-[11px] font-bold"
                            style={{
                              backgroundColor: 'var(--primary-soft)',
                              color: 'var(--primary-soft-text)',
                            }}
                          >
                            {formatBrl(t.maintenanceCost)}
                          </span>
                        )}
                        <UrgencyBadge level={t.urgency} />
                      </div>
                    </div>
                    <p className="text-sm font-semibold">{t.title}</p>
                    <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                      Solicitante: {t.requester.name} ·{' '}
                      {new Date(t.createdAt).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
