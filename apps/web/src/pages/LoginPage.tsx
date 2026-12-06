import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { ShieldCheck, Wrench, User, BarChart3 } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { ThemeSwitcher } from '../components/ThemeSwitcher';

const DEMO_PROFILES = [
  { label: 'Colaborador', email: 'carlos@ticonect.local', Icon: User },
  { label: 'Técnico TI', email: 'tecnico@ticonect.local', Icon: Wrench },
  { label: 'Supervisor', email: 'supervisor@ticonect.local', Icon: ShieldCheck },
  { label: 'Gestor', email: 'gestor@ticonect.local', Icon: BarChart3 },
];

export function LoginPage() {
  const { login, loading } = useAuthStore();
  const [email, setEmail] = useState('carlos@ticonect.local');
  const [password, setPassword] = useState('123456');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await login(email, password);
      toast.success('Login realizado com sucesso!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível entrar.');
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
            Plataforma de gestão de chamados de suporte técnico
          </p>
        </div>

        <section
          className="rounded-2xl border p-6 shadow-xs"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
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
        </section>

        <div className="flex flex-col items-center gap-2">
          <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Tema visual
          </span>
          <ThemeSwitcher />
        </div>
      </div>
    </main>
  );
}
