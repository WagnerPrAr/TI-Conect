import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Building2,
  FileCheck2,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore, type UserProfile } from '../stores/authStore';
import { OnboardingWizard } from './OnboardingWizard';

interface SectorItem {
  id: number;
  name: string;
}

interface AdminUserItem {
  id: number;
  name: string;
  email: string;
  role: UserProfile['role'];
  shift: string;
  active: boolean;
  sectorId: number | null;
  sector: { id: number; name: string } | null;
  _count: {
    requestedTickets: number;
    assignedTickets: number;
  };
}

interface AuditLogItem {
  id: number;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string | null;
  details: string | null;
  createdAt: string;
}

const ROLE_OPTIONS: Array<{ value: UserProfile['role']; label: string }> = [
  { value: 'USER', label: 'Colaborador' },
  { value: 'TECH', label: 'Técnico de TI' },
  { value: 'SUPERVISOR', label: 'Supervisor' },
  { value: 'ADMIN', label: 'Gestor / Admin' },
];

export function AdminUsersPanel() {
  const { token, user: currentUser } = useAuthStore();
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [sectors, setSectors] = useState<SectorItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Setor form
  const [newSectorName, setNewSectorName] = useState('');
  const [savingSector, setSavingSector] = useState(false);

  // User form
  const [showUserForm, setShowUserForm] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserProfile['role']>('USER');
  const [shift, setShift] = useState('1º Turno');
  const [sectorId, setSectorId] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  async function loadAll() {
    if (!token) return;
    setLoading(true);
    try {
      const [usersRes, sectorsRes, auditRes] = await Promise.all([
        fetch('/api/users', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/sectors', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/audit-logs', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const usersData = await usersRes.json();
      const sectorsData = await sectorsRes.json();
      const auditData = await auditRes.json();

      if (!usersRes.ok) throw new Error(usersData.error ?? 'Erro ao carregar usuários.');
      if (Array.isArray(usersData)) setUsers(usersData);
      if (Array.isArray(sectorsData)) {
        setSectors(sectorsData);
        if (!sectorId && sectorsData[0]) setSectorId(String(sectorsData[0].id));
      }
      if (Array.isArray(auditData)) setAuditLogs(auditData);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar administração.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [token]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      `${u.name} ${u.email} ${u.sector?.name ?? ''} ${u.role}`.toLowerCase().includes(q)
    );
  }, [users, search]);

  async function handleAddSector(e: FormEvent) {
    e.preventDefault();
    if (!token || !newSectorName.trim()) return;
    setSavingSector(true);
    try {
      const res = await fetch('/api/sectors', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: newSectorName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao criar setor.');
      toast.success(`Setor "${data.name}" adicionado!`);
      setNewSectorName('');
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar setor.');
    } finally {
      setSavingSector(false);
    }
  }

  async function handleDeleteSector(id: number, sectorName: string) {
    if (!token) return;
    try {
      const res = await fetch(`/api/sectors/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Não foi possível excluir o setor.');
      toast.success(`Setor "${sectorName}" removido.`);
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir setor.');
    }
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSavingUser(true);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name,
          email,
          password,
          role,
          shift,
          sectorId: sectorId ? Number(sectorId) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao cadastrar usuário.');

      toast.success(`Usuário "${data.name}" cadastrado!`);
      setName('');
      setEmail('');
      setPassword('');
      setRole('USER');
      setShowUserForm(false);
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao cadastrar usuário.');
    } finally {
      setSavingUser(false);
    }
  }

  async function handleUpdateUser(
    targetUser: AdminUserItem,
    patch: { role?: UserProfile['role']; active?: boolean }
  ) {
    if (!token) return;
    try {
      const res = await fetch(`/api/users/${targetUser.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao atualizar usuário.');
      toast.success(`Usuário "${targetUser.name}" atualizado.`);
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar usuário.');
    }
  }

  async function handleAnonymizeUser(targetUser: AdminUserItem) {
    if (!token) return;
    const confirmed = window.confirm(
      `Anonimizar "${targetUser.name}" conforme LGPD?\nNome e e-mail serão removidos irreversivelmente e o acesso será bloqueado.`
    );
    if (!confirmed) return;

    try {
      const res = await fetch(`/api/users/${targetUser.id}/anonymize`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao anonimizar usuário.');
      toast.success('Usuário anonimizado conforme LGPD.');
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao anonimizar usuário.');
    }
  }

  const org = currentUser?.organization;

  return (
    <div className="space-y-4">
      {/* Bloco 0: Empresa & Onboarding */}
      <section
        className="flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="break-words text-sm font-bold">
              {org?.name ?? 'Empresa'}
            </h2>
            {org && (
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--primary-soft)',
                  color: 'var(--primary-soft-text)',
                }}
              >
                Plano {org.plan}
              </span>
            )}
          </div>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Limite de alerta preventivo: <strong>{org?.preventiveThreshold ?? 5}</strong> chamados em
            30 dias · Importação em lote e configuração guiada disponíveis.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowOnboarding(true)}
          className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white transition-transform active:scale-95 sm:w-auto"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          <Rocket className="h-3.5 w-3.5" />
          <span>Abrir Assistente de Configuração / Importar CSV</span>
        </button>
      </section>

      {/* Bloco 1: Gestão de Setores */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="mb-3 flex items-center gap-2">
          <Building2 className="h-4 w-4 shrink-0" style={{ color: 'var(--primary)' }} />
          <h2 className="text-sm font-bold">Gestão de Setores ({sectors.length})</h2>
        </div>

        <form onSubmit={handleAddSector} className="mb-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            required
            placeholder="Novo setor (ex: Expedição, Manutenção)..."
            value={newSectorName}
            onChange={(e) => setNewSectorName(e.target.value)}
            className="min-w-0 flex-1 rounded-xl border px-3.5 py-2.5 outline-none"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
          />
          <button
            type="submit"
            disabled={savingSector || !newSectorName.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white transition-transform active:scale-95 disabled:opacity-60"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Adicionar Setor</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {sectors.map((sec) => (
            <div
              key={sec.id}
              className="inline-flex max-w-full items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
            >
              <span className="break-words">{sec.name}</span>
              <button
                type="button"
                onClick={() => handleDeleteSector(sec.id, sec.name)}
                className="rounded p-0.5 transition-colors hover:opacity-75"
                style={{ color: 'var(--text-muted)' }}
                aria-label={`Excluir setor ${sec.name}`}
                title="Excluir setor (apenas se não estiver em uso)"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Bloco 2: Gestão de Usuários */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="mb-3 flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
          <h2 className="text-sm font-bold">Gestão de Usuários ({users.length})</h2>
          <button
            type="button"
            onClick={() => setShowUserForm((v) => !v)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white transition-transform active:scale-95 sm:w-auto"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>{showUserForm ? 'Fechar formulário' : '+ Novo Usuário'}</span>
          </button>
        </div>

        {showUserForm && (
          <form
            onSubmit={handleCreateUser}
            className="mb-4 grid grid-cols-1 gap-3 rounded-xl border p-3.5 sm:grid-cols-2"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
          >
            <div>
              <label className="mb-1 block text-xs font-semibold">Nome completo</label>
              <input
                type="text"
                required
                placeholder="Ex: Maria Clara Souza"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border px-3 py-2.5 outline-none"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">E-mail corporativo</label>
              <input
                type="email"
                required
                autoCapitalize="none"
                autoCorrect="off"
                placeholder="maria@empresa.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border px-3 py-2.5 outline-none"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Senha inicial</label>
              <input
                type="password"
                required
                minLength={6}
                placeholder="Mínimo 6 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border px-3 py-2.5 outline-none"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Perfil de acesso</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserProfile['role'])}
                className="w-full rounded-xl border px-3 py-2.5 outline-none"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                {ROLE_OPTIONS.filter(
                  (opt) => currentUser?.role === 'ADMIN' || opt.value !== 'ADMIN'
                ).map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Setor</label>
              <select
                value={sectorId}
                onChange={(e) => setSectorId(e.target.value)}
                className="w-full rounded-xl border px-3 py-2.5 outline-none"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <option value="">Sem setor específico</option>
                {sectors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Turno</label>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value)}
                className="w-full rounded-xl border px-3 py-2.5 outline-none"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <option value="1º Turno">1º Turno</option>
                <option value="2º Turno">2º Turno</option>
                <option value="3º Turno">3º Turno</option>
                <option value="Comercial">Comercial</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={savingUser}
                className="w-full rounded-xl px-4 py-3 text-xs font-semibold text-white transition-transform active:scale-95 disabled:opacity-60 sm:w-auto"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                {savingUser ? 'Cadastrando...' : 'Salvar Usuário'}
              </button>
            </div>
          </form>
        )}

        <div className="relative mb-3">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="search"
            placeholder="Buscar usuário por nome, e-mail ou setor..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border py-2.5 pr-3.5 pl-10 outline-none"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
          />
        </div>

        {loading ? (
          <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Carregando usuários...
          </p>
        ) : filteredUsers.length === 0 ? (
          <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Nenhum usuário encontrado.
          </p>
        ) : (
          <div className="space-y-2.5">
            {filteredUsers.map((u) => {
              const isSelf = u.id === currentUser?.id;
              const isProtectedAdmin =
                currentUser?.role !== 'ADMIN' && u.role === 'ADMIN';
              const canEditTarget = !isSelf && !isProtectedAdmin;
              return (
                <article
                  key={u.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    opacity: u.active ? 1 : 0.72,
                  }}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="break-words text-sm">{u.name}</strong>
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: u.active ? 'var(--urg-low-bg)' : 'var(--urg-none-bg)',
                          color: u.active ? 'var(--urg-low-text)' : 'var(--urg-none-text)',
                        }}
                      >
                        {u.active ? 'Ativo' : 'Inativo'}
                      </span>
                      {isSelf && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: 'var(--primary-soft)',
                            color: 'var(--primary-soft-text)',
                          }}
                        >
                          Sua conta
                        </span>
                      )}
                    </div>
                    <p className="break-all text-xs" style={{ color: 'var(--text-muted)' }}>
                      {u.email}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {u.sector?.name ?? 'Sem setor'} · {u.shift} · {u._count.requestedTickets}{' '}
                      aberto(s)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <select
                      aria-label={`Perfil de ${u.name}`}
                      disabled={!canEditTarget}
                      value={u.role}
                      onChange={(e) =>
                        handleUpdateUser(u, { role: e.target.value as UserProfile['role'] })
                      }
                      className="rounded-xl border px-2.5 py-2 text-xs font-semibold outline-none disabled:opacity-60"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                    >
                      {ROLE_OPTIONS.filter(
                        (opt) =>
                          currentUser?.role === 'ADMIN' ||
                          opt.value !== 'ADMIN' ||
                          u.role === 'ADMIN'
                      ).map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={!canEditTarget}
                      onClick={() => handleUpdateUser(u, { active: !u.active })}
                      className="inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition-transform active:scale-95 disabled:opacity-50"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                        color: u.active ? 'var(--urg-critical-text)' : 'var(--urg-low-text)',
                      }}
                    >
                      {u.active ? (
                        <>
                          <UserX className="h-3.5 w-3.5" />
                          <span>Desativar</span>
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Ativar</span>
                        </>
                      )}
                    </button>

                    {canEditTarget && !u.email.endsWith('@anonymized.local') && (
                      <button
                        type="button"
                        onClick={() => handleAnonymizeUser(u)}
                        className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-transform active:scale-95"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--text-muted)',
                        }}
                        title="Remover nome e e-mail irreversivelmente conforme LGPD"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        <span>Anonimizar (LGPD)</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Bloco 3: Trilha de Auditoria (LGPD) */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 shrink-0" style={{ color: 'var(--primary)' }} />
            <h2 className="text-sm font-bold">Trilha de Auditoria (LGPD)</h2>
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1 text-xs font-medium"
            style={{ color: 'var(--primary)' }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Atualizar</span>
          </button>
        </div>

        {auditLogs.length === 0 ? (
          <p className="py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Nenhum registro de auditoria até o momento.
          </p>
        ) : (
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border p-2.5 text-xs"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="font-mono-code rounded px-1.5 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: 'var(--primary-soft)',
                      color: 'var(--primary-soft-text)',
                    }}
                  >
                    {log.action}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {new Date(log.createdAt).toLocaleString('pt-BR')}
                  </span>
                </div>
                <p className="mt-1 break-all font-medium">{log.actorEmail}</p>
                {log.details && (
                  <p className="break-words" style={{ color: 'var(--text-muted)' }}>
                    {log.details}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {showOnboarding && (
        <OnboardingWizard onClose={() => setShowOnboarding(false)} onCompleted={loadAll} />
      )}
    </div>
  );
}
