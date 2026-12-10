import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  ClipboardList,
  HardDrive,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '../stores/authStore';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { getUrgencyBarColor, UrgencyBadge } from '../components/UrgencyBadge';
import { SlaBadge, type SlaState } from '../components/SlaBadge';
import { NewTicketFlow } from '../components/NewTicketFlow';
import { EquipmentsView } from '../components/EquipmentsView';
import { TicketDetailDrawer } from '../components/TicketDetailDrawer';
import { ManagementDashboard } from '../components/ManagementDashboard';
import { OnboardingWizard } from '../components/OnboardingWizard';
import { LgpdModal } from '../components/LgpdModal';
import { useRealtimeEvents } from '../hooks/useRealtimeEvents';

type NavTab = 'tickets' | 'new' | 'equipments' | 'management' | 'profile';
type QueueTab = 'all' | 'critical' | 'active' | 'waiting' | 'closed';

interface TicketItem {
  id: number;
  protocol: string;
  title: string;
  category: string;
  urgency: string;
  status: string;
  sla?: SlaState;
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

  const [queueTab, setQueueTab] = useState<QueueTab>('all');
  const [search, setSearch] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('');
  const [sectorFilter, setSectorFilter] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [chatRefreshTick, setChatRefreshTick] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showLgpd, setShowLgpd] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const canManagePanels = user ? ['SUPERVISOR', 'ADMIN'].includes(user.role) : false;

  useEffect(() => {
    if (!canManagePanels && (activeTab === 'equipments' || activeTab === 'management')) {
      setActiveTab('tickets');
    }
  }, [canManagePanels, activeTab]);

  useEffect(() => {
    if (!showNotifications) return;
    function handleOutside(e: MouseEvent) {
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(e.target as Node)
      ) {
        setShowNotifications(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setShowNotifications(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showNotifications]);

  const fetchTickets = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setLoading(true);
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
        if (!silent) toast.error('Erro ao carregar chamados da API.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [token, logout]
  );

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  const { connected, notifications, unreadCount, markAllRead, clearNotifications } =
    useRealtimeEvents({
      onTicketEvent: () => {
        fetchTickets(true);
        setChatRefreshTick((v) => v + 1);
      },
      onChatEvent: (ticketId) => {
        if (selectedTicketId === ticketId) {
          setChatRefreshTick((v) => v + 1);
        }
      },
      onAlertEvent: () => {
        fetchTickets(true);
      },
    });

  const sectorOptions = useMemo(
    () => Array.from(new Set(tickets.map((t) => t.sector.name))).sort(),
    [tickets]
  );

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (queueTab === 'critical' && t.urgency !== 'CRITICAL') return false;
      if (queueTab === 'active' && !['OPEN', 'ANALYZING', 'IN_PROGRESS'].includes(t.status))
        return false;
      if (queueTab === 'waiting' && t.status !== 'WAITING_RESOURCE') return false;
      if (queueTab === 'closed' && !['CLOSED', 'CANCELED'].includes(t.status)) return false;
      if (urgencyFilter && t.urgency !== urgencyFilter) return false;
      if (sectorFilter && t.sector.name !== sectorFilter) return false;
      if (q) {
        const hay = `${t.protocol} ${t.title} ${t.equipment?.assetCode ?? ''} ${t.requester.name} ${t.sector.name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, queueTab, urgencyFilter, sectorFilter, search]);

  if (!user) return null;

  const navItems: Array<{ id: NavTab; label: string; Icon: typeof ClipboardList }> = [
    { id: 'tickets', label: 'Chamados', Icon: ClipboardList },
    { id: 'new', label: 'Novo', Icon: Plus },
    ...(canManagePanels
      ? [
          { id: 'equipments' as const, label: 'Equipamentos', Icon: HardDrive },
          { id: 'management' as const, label: 'Gestão', Icon: BarChart3 },
        ]
      : []),
    { id: 'profile', label: 'Perfil', Icon: User },
  ];

  const queueTabs: Array<{ id: QueueTab; label: string }> = [
    { id: 'all', label: `Todos (${tickets.length})` },
    {
      id: 'critical',
      label: `Críticos (${tickets.filter((t) => t.urgency === 'CRITICAL').length})`,
    },
    {
      id: 'active',
      label: `Em Aberto (${tickets.filter((t) => ['OPEN', 'ANALYZING', 'IN_PROGRESS'].includes(t.status)).length})`,
    },
    {
      id: 'waiting',
      label: `Aguardando (${tickets.filter((t) => t.status === 'WAITING_RESOURCE').length})`,
    },
    {
      id: 'closed',
      label: `Finalizados (${tickets.filter((t) => ['CLOSED', 'CANCELED'].includes(t.status)).length})`,
    },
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
                {ROLE_LABELS[user.role]} ·{' '}
                {user.organization?.name ? `${user.organization.name} · ` : ''}
                {user.sector}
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

          <div className="flex items-center gap-2">
            <div ref={notificationsRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  const next = !showNotifications;
                  setShowNotifications(next);
                  if (next) markAllRead();
                }}
                className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-transform active:scale-95"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
                aria-label="Notificações em tempo real"
                title={connected ? 'Conectado em tempo real (SSE)' : 'Reconectando...'}
              >
                <Bell className="h-4 w-4" />
                <span
                  className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2"
                  style={{
                    backgroundColor: connected ? '#16A34A' : '#94A3B8',
                    borderColor: 'var(--surface)',
                  }}
                />
                {unreadCount > 0 && (
                  <span
                    className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
                    style={{ backgroundColor: 'var(--urg-critical)' }}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div
                  className="absolute top-10 right-0 z-30 w-72 rounded-2xl border p-3 shadow-lg"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold">
                      Notificações {connected ? '· Ao vivo' : ''}
                    </span>
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={clearNotifications}
                        className="text-[11px] font-semibold"
                        style={{ color: 'var(--primary)' }}
                      >
                        Limpar
                      </button>
                    )}
                  </div>

                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      Nenhum evento recente.
                    </p>
                  ) : (
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-xl border p-2.5 text-xs"
                          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold">
                            <span className="truncate">{n.title}</span>
                            <span
                              className="shrink-0 text-[10px]"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {n.createdAt}
                            </span>
                          </div>
                          <p className="mt-0.5 break-words" style={{ color: 'var(--text-muted)' }}>
                            {n.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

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
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-24 sm:pb-8">
        {activeTab === 'tickets' && (
          <div className="space-y-4">
            <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h1 className="text-xl font-bold tracking-tight">
                  Olá, {user.name.split(' ')[0]}
                </h1>
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  {user.role === 'USER'
                    ? 'Acompanhe seus chamados ou abra uma nova solicitação.'
                    : 'Painel de atendimento ordenado por urgência. Toque em um chamado para atuar.'}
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

            {/* Busca e filtros */}
            <section className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <div className="relative sm:col-span-2">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="search"
                  placeholder="Buscar protocolo, título ou ID (ex: IMP-002)..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border py-2.5 pr-3.5 pl-10 outline-none"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                />
              </div>

              <select
                value={urgencyFilter}
                onChange={(e) => setUrgencyFilter(e.target.value)}
                className="rounded-xl border px-3 py-2.5 outline-none"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                aria-label="Filtrar por urgência"
              >
                <option value="">Todas as urgências</option>
                <option value="CRITICAL">Crítica (Vermelho)</option>
                <option value="HIGH">Alta (Laranja)</option>
                <option value="MEDIUM">Média (Amarelo)</option>
                <option value="LOW">Baixa (Verde)</option>
                <option value="NONE">Sem urgência (Cinza)</option>
              </select>

              <select
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                className="rounded-xl border px-3 py-2.5 outline-none"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                aria-label="Filtrar por setor"
              >
                <option value="">Todos os setores</option>
                {sectorOptions.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </section>

            <section
              className="overflow-hidden rounded-2xl border"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              {/* Abas de fila */}
              <div
                className="flex items-center justify-between gap-2 overflow-x-auto border-b px-3"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-1">
                  {queueTabs.map((tab) => {
                    const active = queueTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setQueueTab(tab.id)}
                        className="whitespace-nowrap px-3 py-3 text-xs font-semibold"
                        style={{
                          color: active ? 'var(--primary)' : 'var(--text-muted)',
                          borderBottom: active
                            ? '2px solid var(--primary)'
                            : '2px solid transparent',
                        }}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => fetchTickets()}
                  className="inline-flex shrink-0 items-center gap-1 px-2 text-xs font-medium"
                  style={{ color: 'var(--primary)' }}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Atualizar</span>
                </button>
              </div>

              <div className="p-3.5">
                {loading ? (
                  <p className="py-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                    Carregando chamados...
                  </p>
                ) : filteredTickets.length === 0 ? (
                  <p className="py-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                    Nenhum chamado encontrado com esses filtros.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {filteredTickets.map((t) => (
                      <article
                        key={t.id}
                        onClick={() => setSelectedTicketId(t.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') setSelectedTicketId(t.id);
                        }}
                        className="flex cursor-pointer overflow-hidden rounded-xl border transition-transform active:scale-[0.99]"
                        style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                      >
                        <div
                          className="w-1.5 shrink-0"
                          style={{ backgroundColor: getUrgencyBarColor(t.urgency) }}
                        />
                        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 p-3.5 sm:flex-row sm:items-center">
                          <div className="min-w-0 flex-1 space-y-1">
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
                              <span className="break-words">{t.sector.name}</span>
                            </div>
                            <h3 className="break-words text-sm font-semibold">{t.title}</h3>
                            <p className="break-words text-xs" style={{ color: 'var(--text-muted)' }}>
                              Solicitante: {t.requester.name} ({t.requester.shift})
                            </p>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 sm:flex-col sm:items-end">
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
                            <SlaBadge sla={t.sla} />
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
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

        {activeTab === 'equipments' && canManagePanels && <EquipmentsView />}

        {activeTab === 'management' && canManagePanels && <ManagementDashboard />}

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
                {user.organization && (
                  <div
                    className="col-span-2 rounded-xl border p-3"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  >
                    <span className="block" style={{ color: 'var(--text-muted)' }}>
                      Empresa / Plano
                    </span>
                    <strong className="text-sm">
                      {user.organization.name} · Plano {user.organization.plan}
                    </strong>
                  </div>
                )}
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

            <div
              className="flex items-center justify-between gap-3 rounded-2xl border p-5"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <div>
                <h2 className="text-sm font-semibold">Privacidade e LGPD</h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Consulte termos de uso, auditoria e direitos de anonimização.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLgpd(true)}
                className="shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold"
                style={{ borderColor: 'var(--border)' }}
              >
                Ler Termos
              </button>
            </div>
          </section>
        )}
      </main>

      {selectedTicketId !== null && (
        <TicketDetailDrawer
          ticketId={selectedTicketId}
          realtimeTick={chatRefreshTick}
          onClose={() => setSelectedTicketId(null)}
          onUpdated={() => fetchTickets(true)}
        />
      )}

      {user.role === 'ADMIN' &&
        user.organization?.onboardingDone === false &&
        !onboardingDismissed && (
          <OnboardingWizard onClose={() => setOnboardingDismissed(true)} />
        )}

      {showLgpd && <LgpdModal onClose={() => setShowLgpd(false)} />}

      {/* Mobile Bottom Navigation */}
      <nav
        className={`safe-bottom fixed inset-x-0 bottom-0 z-30 grid ${
          canManagePanels ? 'grid-cols-5' : 'grid-cols-3'
        } border-t pt-2 sm:hidden`}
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
