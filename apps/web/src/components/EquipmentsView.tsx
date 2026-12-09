import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, History, Plus, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '../stores/authStore';
import { UrgencyBadge } from './UrgencyBadge';

interface EquipmentItem {
  id: number;
  assetCode: string;
  type: string;
  model: string;
  status: string;
  sector: { id: number; name: string };
  totalTickets: number;
  ticketsLast30d: number;
  needsPreventive: boolean;
}

interface EquipmentHistoryData {
  id: number;
  assetCode: string;
  type: string;
  model: string;
  sector: { name: string };
  ticketsLast30d: number;
  needsPreventive: boolean;
  tickets: Array<{
    id: number;
    protocol: string;
    title: string;
    urgency: string;
    status: string;
    createdAt: string;
    requester: { name: string };
  }>;
}

const EQ_STATUS: Record<string, string> = {
  ACTIVE: 'Ativo',
  MAINTENANCE: 'Em manutenção',
  RETIRED: 'Desativado',
};

export function EquipmentsView() {
  const { token, user } = useAuthStore();
  const [equipments, setEquipments] = useState<EquipmentItem[]>([]);
  const [sectors, setSectors] = useState<Array<{ id: number; name: string }>>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [assetCode, setAssetCode] = useState('');
  const [type, setType] = useState('Desktop');
  const [model, setModel] = useState('');
  const [sectorId, setSectorId] = useState('');
  const [saving, setSaving] = useState(false);

  const [historyData, setHistoryData] = useState<EquipmentHistoryData | null>(null);

  const canCreate = user && ['TECH', 'SUPERVISOR', 'ADMIN'].includes(user.role);

  async function loadData(query = '') {
    if (!token) return;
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
    loadData();
  }, [token]);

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

  return (
    <section className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Equipamentos</h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Cadastro por ID único e histórico de manutenção vinculado.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] sm:w-auto"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Plus className="h-4 w-4" />
            <span>{showForm ? 'Fechar formulário' : 'Cadastrar Equipamento'}</span>
          </button>
        )}
      </div>

      {showForm && canCreate && (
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

      <div className="relative">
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

      {loading ? (
        <p className="py-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Carregando equipamentos...
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {equipments.map((eq) => (
            <article
              key={eq.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-code break-all text-sm font-bold">{eq.assetCode}</span>
                  <span
                    className="shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-muted)',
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

              <button
                type="button"
                onClick={() => openHistory(eq.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-transform active:scale-95"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              >
                <History className="h-3.5 w-3.5" />
                Ver Histórico de Manutenção
              </button>
            </article>
          ))}
        </div>
      )}

      {historyData && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4">
          <div
            className="safe-bottom max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border p-5 sm:rounded-2xl"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="font-mono-code text-xs font-bold" style={{ color: 'var(--primary)' }}>
                  {historyData.assetCode}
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
                      <UrgencyBadge level={t.urgency} />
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
