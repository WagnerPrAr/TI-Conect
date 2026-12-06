import { useEffect, useState } from 'react';
import { ClipboardList, HardDrive, LogOut, Plus, RefreshCw, User } from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '../stores/authStore';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { getUrgencyBarColor, UrgencyBadge } from '../components/UrgencyBadge';
import { NewTicketFlow } from '../components/NewTicketFlow';
import { EquipmentsView } from '../components/EquipmentsView';

type NavTab = 'tickets' | 'new' | 'equipments' | 'profile';

interface TicketItem {
  id: number;
  protocol: string;
  title: string;
  category: string;
  urgency: string;
  status: string;
  sector: { name: string };
  equipment: { assetCode: string } | null;
  requester: { name: string; shift: string };
}

const STATUS_LABELS: Record<string, string> = {
  OPEN: 'Aberto',
  ANALYZING: 'Em análise',
  IN_PROGRESS: 'Em atendimento',
  WAITING_RESOURCE: 'Aguardando peça',
  CLOSED: 'Finalizado',
  CANCELED: 'Cancelado',
};

const ROLE_LABELS: Record<string, string> = {
  USER: 'Colaborador',
  TECH: 'Técnico de TI',
  SUPERVISOR: 'Supervisor',
  ADMIN: 'Gestor / Admin',
};

export function HomePage() {
  const { user, token, logout } = useAuthStore();
  const [activeTab, setActiveTab] = useState<NavTab>('tickets');
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchTickets() {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/tickets', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json();
      setTickets(Array.isArray(data) ? data : []);
    } catch {
      toast.error('Erro ao carregar chamados da API.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchTickets();
  }, [token]);

  if (!user) return null;

  const navItems: Array<{ id: NavTab; label: string; Icon: typeof ClipboardList }> = [
    { id: 'tickets', label: 'Chamados', Icon: ClipboardList },
    { id: 'new', label: 'Novo', Icon: Plus },
    { id: 'equipments', label: 'Equipamentos', Icon: HardDrive },
    { id: 'profile', label: 'Perfil', Icon: User },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <header
        className="safe-top sticky top-0 z-20 border-b px-4 py-3"
        style={{
          backgroundColor: 'var(--topbar-bg)',
          borderColor: 'var(--topbar-border)',
          color: 'var(--topbar-text)',
        }}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              TI
            </div>
            <div>
              <div className="text-sm font-bold leading-tight">TI Conect</div>
              <div className="text-xs" style={{ color: 'var(--topbar-muted)' }}>
                {ROLE_LABELS[user.role]} · {user.sector}
              </div>
            </div>
          </div>

          <nav className="hidden items-center gap-1 sm:flex" aria-label="Navegação principal">
            {navItems.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--primary-soft)' : 'transparent',
                    color: active ? 'var(--primary-soft-text)' : 'var(--topbar-text)',
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => {
              logout();
              toast.info('Sessão encerrada.');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-transform active:scale-95"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-24 sm:pb-8">
        {activeTab === 'tickets' && (
          <div className="space-y-5">
            <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h1 className="text-xl font-bold tracking-tight">
                  Olá, {user.name.split(' ')[0]}
                </h1>
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  {user.role === 'USER'
                    ? 'Acompanhe seus chamados ou abra uma nova solicitação.'
                    : 'Fila de chamados ordenada por nível de urgência.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('new')}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] sm:w-auto"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                <Plus className="h-4 w-4" />
                <span>Abrir Novo Chamado</span>
              </button>
            </section>

            <section
              className="rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">
                  {user.role === 'USER'
                    ? `Meus Chamados (${tickets.length})`
                    : `Fila de Chamados (${tickets.length})`}
                </h2>
                <button
                  type="button"
                  onClick={fetchTickets}
                  className="inline-flex items-center gap-1 text-xs font-medium"
                  style={{ color: 'var(--primary)' }}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Atualizar
                </button>
              </div>

              {loading ? (
                <p className="py-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                  Carregando chamados...
                </p>
              ) : tickets.length === 0 ? (
                <p className="py-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                  Nenhum chamado registrado até o momento.
                </p>
              ) : (
                <div className="space-y-3">
                  {tickets.map((t) => (
                    <article
                      key={t.id}
                      className="flex overflow-hidden rounded-xl border"
                      style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                    >
                      <div
                        className="w-1.5 shrink-0"
                        style={{ backgroundColor: getUrgencyBarColor(t.urgency) }}
                      />
                      <div className="flex flex-1 flex-col justify-between gap-2 p-3.5 sm:flex-row sm:items-center">
                        <div className="space-y-1">
                          <div
                            className="flex flex-wrap items-center gap-2 text-xs"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <span
                              className="font-mono-code font-semibold"
                              style={{ color: 'var(--text)' }}
                            >
                              #{t.protocol}
                            </span>
                            {t.equipment && (
                              <>
                                <span>·</span>
                                <span className="font-mono-code font-semibold">
                                  {t.equipment.assetCode}
                                </span>
                              </>
                            )}
                            <span>·</span>
                            <span>{t.sector.name}</span>
                          </div>
                          <h3 className="text-sm font-semibold">{t.title}</h3>
                          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            Solicitante: {t.requester.name} ({t.requester.shift})
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end">
                          <UrgencyBadge level={t.urgency} />
                          <span
                            className="rounded-md border px-2 py-0.5 text-xs font-medium"
                            style={{
                              backgroundColor: 'var(--surface)',
                              borderColor: 'var(--border)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            {STATUS_LABELS[t.status] ?? t.status}
                          </span>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'new' && (
          <NewTicketFlow
            onSuccess={() => {
              setActiveTab('tickets');
              fetchTickets();
            }}
            onCancel={() => setActiveTab('tickets')}
          />
        )}

        {activeTab === 'equipments' && <EquipmentsView />}

        {activeTab === 'profile' && (
          <section className="mx-auto max-w-xl space-y-4">
            <div
              className="rounded-2xl border p-5"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <h1 className="text-lg font-bold">{user.name}</h1>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                {user.email}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div
                  className="rounded-xl border p-3"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                >
                  <span className="block" style={{ color: 'var(--text-muted)' }}>
                    Perfil
                  </span>
                  <strong className="text-sm">{ROLE_LABELS[user.role]}</strong>
                </div>
                <div
                  className="rounded-xl border p-3"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                >
                  <span className="block" style={{ color: 'var(--text-muted)' }}>
                    Setor / Turno
                  </span>
                  <strong className="text-sm">
                    {user.sector} · {user.shift}
                  </strong>
                </div>
              </div>
            </div>

            <div
              className="rounded-2xl border p-5"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <h2 className="mb-2 text-sm font-semibold">Tema Visual</h2>
              <p className="mb-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                Escolha a paleta de cores preferida sem alterar a interface.
              </p>
              <ThemeSwitcher />
            </div>
          </section>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t pt-2 sm:hidden"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        aria-label="Navegação mobile"
      >
        {navItems.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className="flex flex-col items-center gap-1 py-1 text-[11px] font-semibold"
              style={{ color: active ? 'var(--primary)' : 'var(--text-muted)' }}
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
