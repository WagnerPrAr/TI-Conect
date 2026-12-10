import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { CheckCircle2, FileSpreadsheet, Rocket, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '../stores/authStore';
import { THEME_OPTIONS, useThemeStore, type ThemeId } from '../stores/themeStore';

interface OnboardingWizardProps {
  onClose: () => void;
  onCompleted?: () => void;
}

const SAMPLE_CSV = `assetCode,type,model,sectorName
CPU-101,Desktop,Dell OptiPlex 3090,Produção
IMP-102,Impressora,Zebra ZT230 Etiquetas,Logística
NBK-103,Notebook,Lenovo ThinkPad E14,Administrativo`;

function parseCsvItems(raw: string) {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items: Array<{ assetCode: string; type: string; model: string; sectorName: string }> = [];
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(/[;,]/).map((p) => p.trim());
    if (i === 0 && /^(assetcode|id|codigo)/i.test(parts[0] ?? '')) {
      continue;
    }
    if (parts.length >= 4 && parts[0] && parts[1] && parts[2] && parts[3]) {
      items.push({
        assetCode: parts[0],
        type: parts[1],
        model: parts[2],
        sectorName: parts[3],
      });
    }
  }
  return items;
}

export function OnboardingWizard({ onClose, onCompleted }: OnboardingWizardProps) {
  const { token, user, setOrganization } = useAuthStore();
  const { setTheme } = useThemeStore();

  const org = user?.organization;
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [orgName, setOrgName] = useState(org?.name ?? '');
  const [defaultTheme, setDefaultTheme] = useState<ThemeId>(
    (org?.defaultTheme as ThemeId) ?? 'indigo'
  );
  const [threshold, setThreshold] = useState(org?.preventiveThreshold ?? 5);

  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [importResult, setImportResult] = useState<{ created: number; skipped: number } | null>(
    null
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  async function handleSaveStep1(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      const res = await fetch('/api/organization', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: orgName,
          defaultTheme,
          preventiveThreshold: Number(threshold),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao salvar empresa.');
      setOrganization(data);
      setTheme(defaultTheme);
      toast.success('Configurações da empresa salvas!');
      setStep(2);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  function handleCsvFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCsvText(reader.result);
    };
    reader.readAsText(file, 'utf-8');
  }

  async function handleImportCsv() {
    if (!token) return;
    const items = parseCsvItems(csvText);
    if (items.length === 0) {
      toast.error('Nenhuma linha válida encontrada. Use: assetCode,type,model,sectorName');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/equipments/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ items }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao importar equipamentos.');
      setImportResult({ created: data.created, skipped: data.skipped });
      toast.success(`Importação concluída: ${data.created} criado(s), ${data.skipped} ignorado(s).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro na importação CSV.');
    } finally {
      setSaving(false);
    }
  }

  async function handleFinishOnboarding() {
    if (!token) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/organization', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ onboardingDone: true }),
      });
      const data = await res.json();
      if (res.ok) {
        setOrganization(data);
      }
      toast.success('Ambiente configurado e pronto para operação!');
      onCompleted?.();
      onClose();
    } catch {
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="safe-bottom max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border p-5 sm:rounded-2xl"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Rocket className="h-5 w-5 shrink-0" style={{ color: 'var(--primary)' }} />
            <div>
              <h2 className="text-base font-bold">Assistente de Configuração Inicial</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Passo {step} de 3
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border p-1.5"
            style={{ borderColor: 'var(--border)' }}
            aria-label="Fechar assistente"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-2">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-1.5 rounded-full"
              style={{ backgroundColor: step >= n ? 'var(--primary)' : 'var(--border)' }}
            />
          ))}
        </div>

        {step === 1 && (
          <form onSubmit={handleSaveStep1} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Nome da Empresa / Instituição</label>
              <input
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full rounded-xl border px-3.5 py-2.5 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold">Tema Visual Padrão</label>
              <div className="grid grid-cols-2 gap-2">
                {THEME_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setDefaultTheme(opt.id);
                      setTheme(opt.id);
                    }}
                    className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold"
                    style={{
                      backgroundColor:
                        defaultTheme === opt.id ? 'var(--primary-soft)' : 'var(--bg)',
                      borderColor: defaultTheme === opt.id ? 'var(--primary)' : 'var(--border)',
                      color:
                        defaultTheme === opt.id ? 'var(--primary-soft-text)' : 'var(--text)',
                    }}
                  >
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: opt.swatch }}
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Limite de Alerta Preventivo (chamados em 30 dias)
              </label>
              <input
                type="number"
                min={2}
                max={50}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="w-full rounded-xl border px-3.5 py-2.5 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl px-4 py-3 text-xs font-semibold text-white disabled:opacity-60"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              {saving ? 'Salvando...' : 'Salvar e Continuar'}
            </button>
          </form>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <FileSpreadsheet className="h-4 w-4" style={{ color: 'var(--primary)' }} />
                <span>Importação em Lote via CSV</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCsvText(SAMPLE_CSV)}
                  className="text-xs font-semibold underline"
                  style={{ color: 'var(--primary)' }}
                >
                  Carregar exemplo
                </button>
                <label className="cursor-pointer text-xs font-semibold underline">
                  Enviar arquivo .csv
                  <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="hidden" />
                </label>
              </div>
            </div>

            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Formato: <code className="font-mono-code">assetCode,type,model,sectorName</code>.
              Setores inexistentes serão criados automaticamente.
            </p>

            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="font-mono-code w-full rounded-xl border p-3 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
            />

            {importResult && (
              <div
                className="rounded-xl border p-3 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--urg-low-bg)',
                  borderColor: 'var(--urg-low)',
                  color: 'var(--urg-low-text)',
                }}
              >
                Importado: {importResult.created} equipamento(s) criado(s) · {importResult.skipped}{' '}
                já existente(s) ignorado(s).
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleImportCsv}
                className="rounded-xl px-4 py-3 text-xs font-semibold text-white disabled:opacity-60"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                {saving ? 'Importando...' : 'Importar Equipamentos'}
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="rounded-xl border px-4 py-3 text-xs font-semibold"
                style={{ borderColor: 'var(--border)' }}
              >
                Avançar para Conclusão
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 text-center">
            <div
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
              style={{ backgroundColor: 'var(--urg-low-bg)', color: 'var(--urg-low-text)' }}
            >
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold">Tudo pronto para sua equipe!</h3>
              <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                Agora você já pode cadastrar os técnicos e colaboradores na aba{' '}
                <strong>Usuários &amp; Setores</strong> e acompanhar os chamados em tempo real.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleFinishOnboarding}
              className="w-full rounded-xl px-4 py-3 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              {saving ? 'Finalizando...' : 'Concluir Configuração'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
