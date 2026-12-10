import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Search,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '../stores/authStore';
import type { KnowledgeArticle } from './KnowledgeBaseView';

interface SectorOption {
  id: number;
  name: string;
}

interface EquipmentOption {
  id: number;
  assetCode: string;
  type: string;
  model: string;
  status?: string;
  sector: { name: string };
}

interface NewTicketFlowProps {
  onSuccess: () => void;
  onCancel: () => void;
}

const TRIAGE_QUESTIONS = [
  { id: 'restarted', label: 'O equipamento foi reiniciado?' },
  { id: 'cables_checked', label: 'Os cabos de energia e rede foram verificados?' },
  { id: 'powered_on', label: 'O equipamento está ligado corretamente na tomada?' },
  { id: 'has_error_message', label: 'Existe alguma mensagem de erro visível na tela?' },
  { id: 'affects_others', label: 'O problema acontece com outros colegas do setor?' },
];

const URGENCY_CHOICES = [
  {
    value: 'NONE',
    label: 'Sem urgência',
    hint: 'Dúvida ou melhoria sem impacto imediato',
    color: 'var(--urg-none)',
    bg: 'var(--urg-none-bg)',
    text: 'var(--urg-none-text)',
  },
  {
    value: 'LOW',
    label: 'Baixa',
    hint: 'Problema leve, consigo continuar trabalhando',
    color: 'var(--urg-low)',
    bg: 'var(--urg-low-bg)',
    text: 'var(--urg-low-text)',
  },
  {
    value: 'MEDIUM',
    label: 'Média',
    hint: 'Atrapalha meu trabalho, mas não parou o setor',
    color: 'var(--urg-medium)',
    bg: 'var(--urg-medium-bg)',
    text: 'var(--urg-medium-text)',
  },
  {
    value: 'HIGH',
    label: 'Alta',
    hint: 'Meu posto de trabalho ou equipamento parou',
    color: 'var(--urg-high)',
    bg: 'var(--urg-high-bg)',
    text: 'var(--urg-high-text)',
  },
  {
    value: 'CRITICAL',
    label: 'Crítica',
    hint: 'Afeta vários usuários, servidor ou atividade essencial',
    color: 'var(--urg-critical)',
    bg: 'var(--urg-critical-bg)',
    text: 'var(--urg-critical-text)',
  },
] as const;

const CATEGORIES = ['Hardware', 'Software', 'Rede / Internet', 'Impressora', 'Periférico', 'Outro'];

export function NewTicketFlow({ onSuccess, onCancel }: NewTicketFlowProps) {
  const { token, user } = useAuthStore();
  const [step, setStep] = useState<1 | 2>(1);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);

  const [sectors, setSectors] = useState<SectorOption[]>([]);
  const [equipments, setEquipments] = useState<EquipmentOption[]>([]);
  const [articles, setArticles] = useState<KnowledgeArticle[]>([]);
  const [faqSearch, setFaqSearch] = useState('');
  const [openFaqId, setOpenFaqId] = useState<number | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Hardware');
  const [urgency, setUrgency] = useState<'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('MEDIUM');
  const [sectorId, setSectorId] = useState<string>('');
  const [shift, setShift] = useState(user?.shift ?? '1º Turno');
  const [equipmentId, setEquipmentId] = useState<string>('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string>('');

  useEffect(() => {
    if (!token) return;
    Promise.all([
      fetch('/api/sectors', { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()),
      fetch('/api/equipments', { headers: { Authorization: `Bearer ${token}` } }).then((r) =>
        r.json()
      ),
      fetch('/api/knowledge', { headers: { Authorization: `Bearer ${token}` } }).then((r) =>
        r.json()
      ),
    ])
      .then(([secData, eqData, faqData]) => {
        if (Array.isArray(secData)) {
          setSectors(secData);
          const own = secData.find((s: SectorOption) => s.name === user?.sector);
          if (own) setSectorId(String(own.id));
          else if (secData[0]) setSectorId(String(secData[0].id));
        }
        if (Array.isArray(eqData)) {
          setEquipments(eqData.filter((eq: EquipmentOption) => eq.status !== 'RETIRED'));
        }
        if (Array.isArray(faqData)) setArticles(faqData);
      })
      .catch(() => toast.error('Não foi possível carregar setores e equipamentos.'));
  }, [token, user?.sector]);

  const suggestedFaqs = useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    const list = q
      ? articles.filter((a) =>
          `${a.title} ${a.summary} ${a.steps} ${a.category}`.toLowerCase().includes(q)
        )
      : articles;
    return list.slice(0, 4);
  }, [articles, faqSearch]);

  const allAnswered = TRIAGE_QUESTIONS.every((q) => typeof answers[q.id] === 'boolean');

  async function handleResolvedAtTriage() {
    if (!token) return;
    setSubmitting(true);
    try {
      await fetch('/api/triage/resolved', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ answers }),
      });
      toast.success('Ótimo! Registramos que a triagem resolveu o problema.');
      onCancel();
    } catch {
      toast.error('Erro ao registrar resolução.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      toast.error('Escolha uma imagem de até 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAttachmentDataUrl(typeof reader.result === 'string' ? reader.result : null);
      setAttachmentName(file.name);
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmitTicket(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title,
          description,
          category,
          urgency,
          sectorId: Number(sectorId),
          shift,
          equipmentId: equipmentId ? Number(equipmentId) : null,
          attachmentDataUrl,
          triageAnswers: answers,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'Erro ao abrir chamado.');
      }
      toast.success(`Chamado #${data.protocol} aberto com sucesso!`);
      if (data.preventiveAlertCreated) {
        toast.warning('Alerta preventivo gerado: este equipamento atingiu 5+ chamados em 30 dias.');
      }
      onSuccess();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao abrir chamado.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => (step === 2 ? setStep(1) : onCancel())}
          className="flex h-10 w-10 items-center justify-center rounded-xl border transition-transform active:scale-95"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          aria-label="Voltar"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-lg font-bold leading-tight">Abrir Novo Chamado</h1>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Etapa {step} de 2 · {step === 1 ? 'Checklist de Triagem' : 'Dados do Chamado'}
          </p>
        </div>
      </div>

      {/* Stepper Bar */}
      <div className="grid grid-cols-2 gap-2">
        <div
          className="h-1.5 rounded-full"
          style={{ backgroundColor: 'var(--primary)' }}
        />
        <div
          className="h-1.5 rounded-full transition-colors"
          style={{ backgroundColor: step === 2 ? 'var(--primary)' : 'var(--border)' }}
        />
      </div>

      {step === 1 ? (
        <div className="space-y-3">
          <div
            className="flex items-start gap-2.5 rounded-xl p-3.5 text-sm"
            style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary-soft-text)' }}
          >
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Responda rapidinho antes de acionar a TI. Isso agiliza o diagnóstico e evita espera desnecessária.
            </span>
          </div>

          {articles.length > 0 && (
            <div
              className="space-y-2.5 rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 shrink-0" style={{ color: 'var(--primary)' }} />
                <h2 className="text-sm font-bold">Antes de abrir, veja soluções rápidas (FAQ)</h2>
              </div>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="search"
                  placeholder="Ex: impressora, lento, rede, monitor..."
                  value={faqSearch}
                  onChange={(e) => setFaqSearch(e.target.value)}
                  className="w-full rounded-xl border py-2 pr-3 pl-9 text-sm outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                />
              </div>

              {suggestedFaqs.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Nenhuma solução encontrada para essa busca. Continue respondendo abaixo.
                </p>
              ) : (
                <div className="space-y-2">
                  {suggestedFaqs.map((faq) => {
                    const isOpen = openFaqId === faq.id;
                    return (
                      <div
                        key={faq.id}
                        className="rounded-xl border p-3"
                        style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                      >
                        <button
                          type="button"
                          onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                          className="flex w-full items-start justify-between gap-2 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <span
                              className="text-[11px] font-semibold"
                              style={{ color: 'var(--primary)' }}
                            >
                              {faq.category}
                            </span>
                            <div className="break-words text-xs font-semibold">{faq.title}</div>
                            <div
                              className="break-words text-[11px]"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {faq.summary}
                            </div>
                          </div>
                          {isOpen ? (
                            <ChevronUp className="mt-0.5 h-4 w-4 shrink-0" />
                          ) : (
                            <ChevronDown className="mt-0.5 h-4 w-4 shrink-0" />
                          )}
                        </button>
                        {isOpen && (
                          <div
                            className="mt-2 border-t pt-2 text-xs whitespace-pre-line break-words"
                            style={{ borderColor: 'var(--border)' }}
                          >
                            {faq.steps}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {TRIAGE_QUESTIONS.map((q, idx) => {
            const val = answers[q.id];
            return (
              <div
                key={q.id}
                className="rounded-2xl border p-4"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <p className="mb-3 text-sm font-semibold">
                  {idx + 1}. {q.label}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: true }))}
                    className="rounded-xl border py-3 text-sm font-semibold transition-transform active:scale-95"
                    style={{
                      backgroundColor: val === true ? 'var(--primary)' : 'var(--bg)',
                      borderColor: val === true ? 'var(--primary)' : 'var(--border)',
                      color: val === true ? '#FFFFFF' : 'var(--text)',
                    }}
                  >
                    Sim
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: false }))}
                    className="rounded-xl border py-3 text-sm font-semibold transition-transform active:scale-95"
                    style={{
                      backgroundColor: val === false ? 'var(--primary)' : 'var(--bg)',
                      borderColor: val === false ? 'var(--primary)' : 'var(--border)',
                      color: val === false ? '#FFFFFF' : 'var(--text)',
                    }}
                  >
                    Não
                  </button>
                </div>
              </div>
            );
          })}

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              disabled={!allAnswered}
              onClick={() => {
                if (answers.affects_others) setUrgency('CRITICAL');
                setStep(2);
              }}
              className="w-full rounded-xl px-4 py-3.5 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              {allAnswered
                ? 'Continuar para Abrir Chamado'
                : 'Responda todas as perguntas para continuar'}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={handleResolvedAtTriage}
              className="flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--urg-low-bg)',
                borderColor: 'var(--urg-low)',
                color: 'var(--urg-low-text)',
              }}
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Resolvido! Não preciso mais de suporte</span>
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmitTicket}
          className="space-y-4 rounded-2xl border p-4 sm:p-5"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div>
            <label className="mb-1.5 block text-sm font-medium">Título resumido do problema</label>
            <input
              type="text"
              required
              placeholder="Ex: Impressora de etiquetas travando papel"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border px-3.5 py-3 outline-none"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium">Setor</label>
              <select
                required
                value={sectorId}
                onChange={(e) => setSectorId(e.target.value)}
                className="w-full rounded-xl border px-3 py-3 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                {sectors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Turno</label>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value)}
                className="w-full rounded-xl border px-3 py-3 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <option value="1º Turno">1º Turno</option>
                <option value="2º Turno">2º Turno</option>
                <option value="3º Turno">3º Turno</option>
                <option value="Comercial">Comercial</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium">
                ID do Equipamento (opcional)
              </label>
              <select
                value={equipmentId}
                onChange={(e) => setEquipmentId(e.target.value)}
                className="w-full rounded-xl border px-3 py-3 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <option value="">Sem equipamento específico</option>
                {equipments.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.assetCode} — {eq.type} ({eq.sector.name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Categoria</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border px-3 py-3 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">Nível de Urgência</label>
            <div className="space-y-2">
              {URGENCY_CHOICES.map((u) => {
                const selected = urgency === u.value;
                return (
                  <button
                    key={u.value}
                    type="button"
                    onClick={() => setUrgency(u.value)}
                    className="flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-transform active:scale-[0.99]"
                    style={{
                      backgroundColor: selected ? u.bg : 'var(--bg)',
                      borderColor: selected ? u.color : 'var(--border)',
                    }}
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full"
                      style={{ backgroundColor: u.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <div
                        className="text-sm font-semibold"
                        style={{ color: selected ? u.text : 'var(--text)' }}
                      >
                        {u.label}
                      </div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {u.hint}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium">Descrição do problema</label>
            <textarea
              required
              rows={3}
              placeholder="Conte rapidamente o que aconteceu e se apareceu alguma mensagem de erro..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border px-3.5 py-3 outline-none"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Foto ou print do erro (opcional)
            </label>
            <label
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-3 text-sm font-medium"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
            >
              <Camera className="h-4 w-4" />
              <span>{attachmentName || 'Tirar foto ou escolher imagem (máx 1 MB)'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl px-4 py-3.5 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            {submitting ? 'Enviando chamado...' : 'Confirmar e Abrir Chamado'}
          </button>
        </form>
      )}
    </section>
  );
}
