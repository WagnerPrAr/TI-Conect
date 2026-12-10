import { useEffect, useState, type FormEvent } from 'react';
import { MessageSquareWarning, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '../stores/authStore';
import { UrgencyBadge } from './UrgencyBadge';
import { SlaBadge, type SlaState } from './SlaBadge';

interface TicketDetail {
  id: number;
  protocol: string;
  title: string;
  description: string;
  category: string;
  shift: string;
  urgency: string;
  status: string;
  maintenanceCost?: number | null;
  sla?: SlaState;
  attachmentPath: string | null;
  createdAt: string;
  sector: { name: string };
  equipment: { assetCode: string; type: string; model: string } | null;
  requester: { id: number; name: string; shift: string };
  technician: { id: number; name: string } | null;
  triage: { answersJson: string } | null;
  logs: Array<{
    id: number;
    oldStatus: string | null;
    newStatus: string | null;
    note: string;
    createdAt: string;
    author: { name: string; role: string };
  }>;
  chatMessages: Array<{
    id: number;
    message: string;
    createdAt: string;
    sender: { id: number; name: string; role: string };
  }>;
}

interface TicketDetailDrawerProps {
  ticketId: number;
  realtimeTick?: number;
  onClose: () => void;
  onUpdated: () => void;
}

const STATUS_OPTIONS = [
  { value: 'OPEN', label: 'Aberto' },
  { value: 'ANALYZING', label: 'Em análise' },
  { value: 'IN_PROGRESS', label: 'Em atendimento' },
  { value: 'WAITING_RESOURCE', label: 'Aguardando peça ou recurso' },
  { value: 'CLOSED', label: 'Finalizado' },
  { value: 'CANCELED', label: 'Cancelado' },
];

const TRIAGE_LABELS: Record<string, string> = {
  restarted: 'Equipamento reiniciado',
  cables_checked: 'Cabos verificados',
  powered_on: 'Ligado na tomada',
  has_error_message: 'Mensagem de erro na tela',
  affects_others: 'Afeta outros colegas',
};

const CHAT_ELIGIBLE_URGENCIES = new Set(['MEDIUM', 'HIGH', 'CRITICAL']);

const CHAT_ACCENT: Record<string, { color: string; bg: string; text: string }> = {
  CRITICAL: {
    color: 'var(--urg-critical)',
    bg: 'var(--urg-critical-bg)',
    text: 'var(--urg-critical-text)',
  },
  HIGH: {
    color: 'var(--urg-high)',
    bg: 'var(--urg-high-bg)',
    text: 'var(--urg-high-text)',
  },
  MEDIUM: {
    color: 'var(--urg-medium)',
    bg: 'var(--urg-medium-bg)',
    text: 'var(--urg-medium-text)',
  },
};

function formatBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function parseCostInput(raw: string): number | null {
  const trimmed = raw.trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '');
  if (!trimmed) return null;
  const normalized = trimmed.includes(',')
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return Number.NaN;
  return Math.round(num * 100) / 100;
}

export function TicketDetailDrawer({
  ticketId,
  realtimeTick,
  onClose,
  onUpdated,
}: TicketDetailDrawerProps) {
  const { token, user } = useAuthStore();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activePanel, setActivePanel] = useState<'details' | 'chat'>('details');

  const [newStatus, setNewStatus] = useState('OPEN');
  const [statusNote, setStatusNote] = useState('');
  const [costInput, setCostInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [saving, setSaving] = useState(false);

  const canManageStatus =
    user?.role === 'TECH' || user?.role === 'SUPERVISOR' || user?.role === 'ADMIN';

  async function loadDetail(silent = false) {
    if (!token) return;
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/tickets/${ticketId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao carregar chamado.');
      setTicket(data);
      if (!silent) {
        setNewStatus(data.status);
        setCostInput(
          typeof data.maintenanceCost === 'number'
            ? data.maintenanceCost.toFixed(2).replace('.', ',')
            : ''
        );
      }
    } catch (err) {
      if (!silent) toast.error(err instanceof Error ? err.message : 'Erro ao carregar detalhes.');
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    setActivePanel('details');
    loadDetail();
  }, [ticketId, token]);

  useEffect(() => {
    if (realtimeTick) {
      loadDetail(true);
    }
  }, [realtimeTick]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Fallback lento caso o SSE esteja desconectado enquanto o Chat Emergencial está aberto
  useEffect(() => {
    if (activePanel !== 'chat') return;
    const timer = setInterval(() => loadDetail(true), 20000);
    return () => clearInterval(timer);
  }, [activePanel, ticketId, token]);

  async function handleStatusUpdate(e: FormEvent) {
    e.preventDefault();
    if (!token || !ticket) return;

    let maintenanceCostPayload: number | null | undefined;
    if (canManageStatus && newStatus === 'CLOSED') {
      const parsedCost = parseCostInput(costInput);
      if (Number.isNaN(parsedCost)) {
        toast.error('Informe um valor de custo válido (ex: 150,00) ou deixe em branco.');
        return;
      }
      maintenanceCostPayload = parsedCost;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/tickets/${ticket.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: newStatus,
          note: statusNote,
          ...(maintenanceCostPayload !== undefined ? { maintenanceCost: maintenanceCostPayload } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao atualizar status.');
      setTicket(data);
      setStatusNote('');
      toast.success('Status do chamado atualizado!');
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelOpenTicket() {
    if (!token || !ticket) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/tickets/${ticket.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: 'CANCELED', note: 'Cancelado pelo solicitante.' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao cancelar chamado.');
      setTicket(data);
      toast.success('Chamado cancelado.');
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao cancelar chamado.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (!token || !ticket || !noteInput.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/tickets/${ticket.id}/notes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ note: noteInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao registrar observação.');
      setNoteInput('');
      toast.success('Observação registrada.');
      loadDetail(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao registrar observação.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSendChat(e: FormEvent) {
    e.preventDefault();
    if (!token || !ticket || !chatInput.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/tickets/${ticket.id}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: chatInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao enviar mensagem.');
      setChatInput('');
      loadDetail(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setSaving(false);
    }
  }

  const triageMap: Record<string, boolean> | null = ticket?.triage
    ? (() => {
        try {
          return JSON.parse(ticket.triage.answersJson) as Record<string, boolean>;
        } catch {
          return null;
        }
      })()
    : null;

  const canShowChat = Boolean(
    ticket &&
      CHAT_ELIGIBLE_URGENCIES.has(ticket.urgency) &&
      (ticket.urgency === 'CRITICAL' || user?.role !== 'USER' || ticket.chatMessages.length > 0)
  );
  const chatTheme = (ticket && CHAT_ACCENT[ticket.urgency]) ?? CHAT_ACCENT.CRITICAL;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-end bg-black/45 sm:items-stretch"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        className="safe-bottom flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl border sm:max-h-dvh sm:max-w-lg sm:rounded-none sm:border-y-0 sm:border-r-0"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div
          className="flex items-start justify-between gap-3 border-b p-4"
          style={{ borderColor: 'var(--border)' }}
        >
          {ticket ? (
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="font-mono-code text-xs font-bold" style={{ color: 'var(--primary)' }}>
                  #{ticket.protocol}
                </span>
                {ticket.equipment && (
                  <span className="font-mono-code text-xs font-semibold">
                    · {ticket.equipment.assetCode}
                  </span>
                )}
                <UrgencyBadge level={ticket.urgency} />
                <SlaBadge sla={ticket.sla} />
              </div>
              <h2 className="break-words text-base font-bold leading-snug">{ticket.title}</h2>
            </div>
          ) : (
            <div className="text-sm font-semibold">Detalhes do Chamado</div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border p-1.5"
            style={{ borderColor: 'var(--border)' }}
            aria-label="Fechar detalhes"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {canShowChat && ticket && (
          <div className="grid grid-cols-2 border-b" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => setActivePanel('details')}
              className="py-2.5 text-xs font-semibold"
              style={{
                borderBottom:
                  activePanel === 'details' ? '2px solid var(--primary)' : '2px solid transparent',
                color: activePanel === 'details' ? 'var(--primary)' : 'var(--text-muted)',
              }}
            >
              Detalhes &amp; Histórico
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('chat')}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold"
              style={{
                borderBottom:
                  activePanel === 'chat'
                    ? `2px solid ${chatTheme.color}`
                    : '2px solid transparent',
                color: activePanel === 'chat' ? chatTheme.color : 'var(--text-muted)',
              }}
            >
              <MessageSquareWarning className="h-3.5 w-3.5" />
              Chat Emergencial ({ticket.chatMessages.length})
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4" style={{ overscrollBehavior: 'contain' }}>
          {loading || !ticket ? (
            <p className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              Carregando chamado...
            </p>
          ) : activePanel === 'chat' && canShowChat ? (
            <div className="flex h-full flex-col justify-between gap-3">
              <div
                className="rounded-xl p-3 text-xs"
                style={{
                  backgroundColor: chatTheme.bg,
                  color: chatTheme.text,
                }}
              >
                Canal emergencial para chamados acima de Baixa (Média, Alta e Crítica). Toda a
                conversa fica registrada no histórico oficial do chamado.
              </div>

              <div className="flex-1 space-y-2.5">
                {ticket.chatMessages.length === 0 ? (
                  <p className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Nenhuma mensagem enviada ainda. Inicie o contato emergencial abaixo.
                  </p>
                ) : (
                  ticket.chatMessages.map((m) => {
                    const isMe = m.sender.id === user?.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className="max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm"
                          style={{
                            backgroundColor: isMe ? 'var(--primary)' : 'var(--bg)',
                            color: isMe ? '#FFFFFF' : 'var(--text)',
                            border: isMe ? 'none' : '1px solid var(--border)',
                          }}
                        >
                          <div className="mb-0.5 text-[11px] font-semibold opacity-80">
                            {m.sender.name}
                          </div>
                          <div>{m.message}</div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleSendChat} className="flex gap-2 pt-2">
                <input
                  type="text"
                  placeholder="Digite uma mensagem emergencial..."
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  className="flex-1 rounded-xl border px-3 py-2.5 outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                />
                <button
                  type="submit"
                  disabled={saving || !chatInput.trim()}
                  className="inline-flex items-center justify-center rounded-xl px-4 text-white disabled:opacity-50"
                  style={{ backgroundColor: chatTheme.color }}
                  aria-label="Enviar mensagem"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div
                  className="rounded-xl border p-2.5"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                >
                  <span className="block" style={{ color: 'var(--text-muted)' }}>
                    Solicitante
                  </span>
                  <strong>{ticket.requester.name}</strong>
                </div>
                <div
                  className="rounded-xl border p-2.5"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                >
                  <span className="block" style={{ color: 'var(--text-muted)' }}>
                    Setor / Turno
                  </span>
                  <strong>
                    {ticket.sector.name} · {ticket.shift}
                  </strong>
                </div>
                <div
                  className="rounded-xl border p-2.5"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                >
                  <span className="block" style={{ color: 'var(--text-muted)' }}>
                    Categoria
                  </span>
                  <strong>{ticket.category}</strong>
                </div>
                <div
                  className="rounded-xl border p-2.5"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                >
                  <span className="block" style={{ color: 'var(--text-muted)' }}>
                    Técnico Responsável
                  </span>
                  <strong>{ticket.technician?.name ?? 'Aguardando atribuição'}</strong>
                </div>
                {(typeof ticket.maintenanceCost === 'number' || ticket.status === 'CLOSED') && (
                  <div
                    className="col-span-2 rounded-xl border p-2.5"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  >
                    <span className="block" style={{ color: 'var(--text-muted)' }}>
                      Custo da Manutenção
                    </span>
                    <strong>
                      {typeof ticket.maintenanceCost === 'number'
                        ? formatBrl(ticket.maintenanceCost)
                        : 'Não informado'}
                    </strong>
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-1 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Descrição
                </h3>
                <p
                  className="rounded-xl border p-3 text-sm"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                >
                  {ticket.description}
                </p>
              </div>

              {ticket.attachmentPath && (
                <div>
                  <h3 className="mb-1 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Anexo enviado
                  </h3>
                  <img
                    src={ticket.attachmentPath}
                    alt="Anexo do chamado"
                    className="max-h-56 w-full rounded-xl border object-contain"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
              )}

              {triageMap && (
                <div>
                  <h3 className="mb-1.5 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Respostas do Checklist de Triagem
                  </h3>
                  <div
                    className="space-y-1 rounded-xl border p-3 text-xs"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  >
                    {Object.entries(triageMap).map(([key, val]) => (
                      <div key={key} className="flex justify-between gap-2">
                        <span>{TRIAGE_LABELS[key] ?? key}</span>
                        <strong style={{ color: val ? 'var(--urg-low-text)' : 'var(--text-muted)' }}>
                          {val ? 'Sim' : 'Não'}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {canManageStatus && (
                <form
                  onSubmit={handleStatusUpdate}
                  className="space-y-2.5 rounded-xl border p-3.5"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                >
                  <div className="text-xs font-semibold">Atualizar Status do Atendimento</div>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  {newStatus === 'CLOSED' && (
                    <div
                      className="space-y-1 rounded-xl border p-2.5"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                    >
                      <label className="block text-xs font-semibold">
                        Custo do reparo / manutenção (R$) — opcional
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="Ex: 150,00 (deixe em branco se não houver)"
                        value={costInput}
                        onChange={(e) => setCostInput(e.target.value)}
                        className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                        style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                      />
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Se não informado, este atendimento não influenciará os gráficos nem as médias de gastos.
                      </p>
                    </div>
                  )}

                  <input
                    type="text"
                    placeholder="Observação opcional sobre esta mudança..."
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full rounded-xl px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
                    style={{ backgroundColor: 'var(--primary)' }}
                  >
                    {saving ? 'Salvando...' : 'Salvar Status'}
                  </button>
                </form>
              )}

              {user?.role === 'USER' &&
                ticket.requester.id === user.id &&
                ticket.status === 'OPEN' && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleCancelOpenTicket}
                    className="w-full rounded-xl border px-4 py-2.5 text-xs font-semibold disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--urg-critical-bg)',
                      borderColor: 'var(--urg-critical)',
                      color: 'var(--urg-critical-text)',
                    }}
                  >
                    Cancelar Chamado
                  </button>
                )}

              <div>
                <h3 className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Linha do Tempo e Observações ({ticket.logs.length})
                </h3>
                <div className="space-y-2">
                  {ticket.logs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-r-xl border-l-3 p-2.5 text-xs"
                      style={{
                        borderLeftColor: 'var(--primary)',
                        backgroundColor: 'var(--bg)',
                      }}
                    >
                      <div className="mb-0.5 flex justify-between gap-2 font-semibold">
                        <span>{log.author.name}</span>
                        <span style={{ color: 'var(--text-muted)' }}>
                          {new Date(log.createdAt).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p>{log.note}</p>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddNote} className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    placeholder="Adicionar observação..."
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    className="flex-1 rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  />
                  <button
                    type="submit"
                    disabled={saving || !noteInput.trim()}
                    className="rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                    style={{ backgroundColor: 'var(--primary)' }}
                  >
                    Registrar
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
