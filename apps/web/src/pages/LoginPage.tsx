import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { ShieldCheck, Wrench, User, BarChart3, Building2 } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { LgpdModal } from '../components/LgpdModal';
import { resetDemoDb } from '../lib/demoApi';

const isDemoMode = import.meta.env.VITE_DEMO_MODE === 'true';

const DEMO_PROFILES = [
  { label: 'Colaborador', email: 'carlos@ticonect.local', Icon: User },
  { label: 'Técnico TI', email: 'tecnico@ticonect.local', Icon: Wrench },
  { label: 'Supervisor', email: 'supervisor@ticonect.local', Icon: ShieldCheck },
  { label: 'Gestor', email: 'gestor@ticonect.local', Icon: BarChart3 },
];

export function LoginPage() {
  const { login, registerOrganization, loading } = useAuthStore();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [showLgpd, setShowLgpd] = useState(false);

  // Login state
  const [email, setEmail] = useState('carlos@ticonect.local');
  const [password, setPassword] = useState('123456');

  // Register org state
  const [organizationName, setOrganizationName] = useState('');
  const [adminName, setAdminName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [plan, setPlan] = useState<'STARTER' | 'PRO' | 'ENTERPRISE'>('STARTER');

  async function handleSubmitLogin(e: FormEvent) {
    e.preventDefault();
    try {
      await login(email, password);
      toast.success('Login realizado com sucesso!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível entrar.');
    }
  }

  async function handleSubmitRegister(e: FormEvent) {
    e.preventDefault();
    try {
      await registerOrganization({
        organizationName,
        adminName,
        email: regEmail,
        password: regPassword,
        plan,
      });
      toast.success('Empresa cadastrada! Vamos configurar seu ambiente.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível cadastrar a empresa.');
    }
  }

  return (
    <main className="safe-top safe-bottom flex min-h-dvh flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div
            className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl text-lg font-bold text-white shadow-sm"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            TI
          </div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'var(--text)' }}>
            TI Conect
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
            Plataforma SaaS de gestão de chamados de suporte técnico
          </p>
          {isDemoMode && (
            <span
              className="mt-2 inline-flex items-center rounded-full px-3 py-1 text-xs font-medium"
              style={{
                backgroundColor: 'var(--primary-soft, rgba(99, 102, 241, 0.14))',
                color: 'var(--primary)',
                border: '1px solid var(--border)',
              }}
            >
              Modo Demonstração Interativa · GitHub Pages
            </span>
          )}
        </div>

        <section
          className="overflow-hidden rounded-2xl border shadow-xs"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="grid grid-cols-2 border-b" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => setMode('login')}
              className="py-3 text-xs font-semibold"
              style={{
                color: mode === 'login' ? 'var(--primary)' : 'var(--text-muted)',
                borderBottom:
                  mode === 'login' ? '2px solid var(--primary)' : '2px solid transparent',
              }}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className="inline-flex items-center justify-center gap-1.5 py-3 text-xs font-semibold"
              style={{
                color: mode === 'register' ? 'var(--primary)' : 'var(--text-muted)',
                borderBottom:
                  mode === 'register' ? '2px solid var(--primary)' : '2px solid transparent',
              }}
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>Cadastrar Empresa</span>
            </button>
          </div>

          <div className="p-6">
            {mode === 'login' ? (
              <>
                <form onSubmit={handleSubmitLogin} className="space-y-4">
                  <div>
                    <label
                      htmlFor="email"
                      className="mb-1.5 block text-sm font-medium"
                      style={{ color: 'var(--text)' }}
                    >
                      E-mail corporativo
                    </label>
                    <input
                      id="email"
                      type="email"
                      required
                      autoCapitalize="none"
                      autoCorrect="off"
                      enterKeyHint="next"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border px-3.5 py-3 outline-none transition-colors"
                      style={{
                        backgroundColor: 'var(--bg)',
                        borderColor: 'var(--border)',
                        color: 'var(--text)',
                      }}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="password"
                      className="mb-1.5 block text-sm font-medium"
                      style={{ color: 'var(--text)' }}
                    >
                      Senha
                    </label>
                    <input
                      id="password"
                      type="password"
                      required
                      enterKeyHint="done"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border px-3.5 py-3 outline-none transition-colors"
                      style={{
                        backgroundColor: 'var(--bg)',
                        borderColor: 'var(--border)',
                        color: 'var(--text)',
                      }}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-xl px-4 py-3.5 text-base font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
                    style={{ backgroundColor: 'var(--primary)' }}
                  >
                    {loading ? 'Entrando...' : 'Entrar no TI Conect'}
                  </button>
                </form>

                <div className="mt-5 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
                  <p className="mb-2.5 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    Acesso rápido para demonstração (senha: 123456)
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {DEMO_PROFILES.map(({ label, email: demoEmail, Icon }) => (
                      <button
                        key={demoEmail}
                        type="button"
                        onClick={() => {
                          setEmail(demoEmail);
                          setPassword('123456');
                        }}
                        className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-transform active:scale-95"
                        style={{
                          backgroundColor: email === demoEmail ? 'var(--primary-soft)' : 'var(--bg)',
                          borderColor: email === demoEmail ? 'var(--primary)' : 'var(--border)',
                          color: email === demoEmail ? 'var(--primary-soft-text)' : 'var(--text)',
                        }}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <form onSubmit={handleSubmitRegister} className="space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Nome da empresa ou escola
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Metalúrgica Sete Lagoas"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    className="w-full rounded-xl border px-3.5 py-2.5 outline-none"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Seu nome (Administrador)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: João Silva"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className="w-full rounded-xl border px-3.5 py-2.5 outline-none"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold">E-mail corporativo</label>
                  <input
                    type="email"
                    required
                    autoCapitalize="none"
                    autoCorrect="off"
                    placeholder="ti@suaempresa.com"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full rounded-xl border px-3.5 py-2.5 outline-none"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Senha</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="Mín. 6 dígitos"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full rounded-xl border px-3.5 py-2.5 outline-none"
                      style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold">Plano inicial</label>
                    <select
                      value={plan}
                      onChange={(e) =>
                        setPlan(e.target.value as 'STARTER' | 'PRO' | 'ENTERPRISE')
                      }
                      className="w-full rounded-xl border px-3 py-2.5 outline-none"
                      style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                    >
                      <option value="STARTER">Starter / Educacional</option>
                      <option value="PRO">Profissional</option>
                      <option value="ENTERPRISE">Enterprise</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl px-4 py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
                  style={{ backgroundColor: 'var(--primary)' }}
                >
                  {loading ? 'Criando ambiente...' : 'Criar Conta da Empresa'}
                </button>
              </form>
            )}
          </div>
        </section>

        <div className="flex flex-col items-center gap-2">
          <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Tema visual
          </span>
          <ThemeSwitcher />
          <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setShowLgpd(true)}
              className="text-xs underline"
              style={{ color: 'var(--text-muted)' }}
            >
              Termos de Uso &amp; Privacidade (LGPD)
            </button>
            {isDemoMode && (
              <button
                type="button"
                onClick={() => {
                  resetDemoDb();
                  window.location.reload();
                }}
                className="text-xs underline"
                style={{ color: 'var(--primary)' }}
              >
                Restaurar dados da demo
              </button>
            )}
          </div>
        </div>
      </div>

      {showLgpd && <LgpdModal onClose={() => setShowLgpd(false)} />}
    </main>
  );
}
