import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '../stores/authStore';

export interface KnowledgeArticle {
  id: number;
  title: string;
  category: string;
  summary: string;
  steps: string;
  updatedAt: string;
}

const ARTICLE_CATEGORIES = ['Impressora', 'Software', 'Rede / Internet', 'Hardware', 'Periférico'];

export function KnowledgeBaseView() {
  const { token, user } = useAuthStore();
  const [articles, setArticles] = useState<KnowledgeArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Software');
  const [summary, setSummary] = useState('');
  const [steps, setSteps] = useState('');
  const [saving, setSaving] = useState(false);

  const canManage = user?.role === 'SUPERVISOR' || user?.role === 'ADMIN';

  async function loadArticles() {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/knowledge', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (Array.isArray(data)) setArticles(data);
    } catch {
      toast.error('Erro ao carregar Base de Conhecimento.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadArticles();
  }, [token]);

  const categories = useMemo(
    () => Array.from(new Set(articles.map((a) => a.category))).sort(),
    [articles]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles.filter((a) => {
      if (categoryFilter && a.category !== categoryFilter) return false;
      if (q) {
        const hay = `${a.title} ${a.summary} ${a.steps} ${a.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [articles, search, categoryFilter]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      const res = await fetch('/api/knowledge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ title, category, summary, steps }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao salvar artigo.');
      toast.success('Artigo publicado na Base de Conhecimento!');
      setTitle('');
      setSummary('');
      setSteps('');
      setShowForm(false);
      loadArticles();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar artigo.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!token) return;
    try {
      const res = await fetch(`/api/knowledge/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Erro ao excluir artigo.');
      toast.success('Artigo removido.');
      setArticles((prev) => prev.filter((a) => a.id !== id));
    } catch {
      toast.error('Não foi possível excluir o artigo.');
    }
  }

  return (
    <section
      className="space-y-4 rounded-2xl border p-4"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 shrink-0" style={{ color: 'var(--primary)' }} />
          <div>
            <h2 className="text-sm font-bold">Base de Conhecimento (FAQ)</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Soluções rápidas exibidas aos colaboradores durante o Checklist de Triagem.
            </p>
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white transition-transform active:scale-95 sm:w-auto"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showForm ? 'Fechar formulário' : '+ Novo Artigo'}</span>
          </button>
        )}
      </div>

      {showForm && canManage && (
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-xl border p-3.5"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Título da solução</label>
              <input
                type="text"
                required
                placeholder="Ex: Como destravar fila de impressão"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border px-3 py-2.5 outline-none"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Categoria</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border px-3 py-2.5 outline-none"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                {ARTICLE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Resumo curto</label>
            <input
              type="text"
              required
              placeholder="Uma frase explicando quando usar este guia..."
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full rounded-xl border px-3 py-2.5 outline-none"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Passo a passo</label>
            <textarea
              required
              rows={3}
              placeholder={'1. Primeiro passo...\n2. Segundo passo...'}
              value={steps}
              onChange={(e) => setSteps(e.target.value)}
              className="w-full rounded-xl border px-3 py-2.5 outline-none"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl px-4 py-2.5 text-xs font-semibold text-white transition-transform active:scale-95 disabled:opacity-60 sm:w-auto"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            {saving ? 'Publicando...' : 'Publicar Artigo'}
          </button>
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
            placeholder="Buscar solução por palavra-chave..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border py-2.5 pr-3.5 pl-10 outline-none"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border px-3 py-2.5 outline-none"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
          aria-label="Filtrar artigos por categoria"
        >
          <option value="">Todas as categorias</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          Carregando artigos...
        </p>
      ) : filtered.length === 0 ? (
        <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          Nenhum artigo encontrado.
        </p>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((art) => {
            const open = expandedId === art.id;
            return (
              <article
                key={art.id}
                className="rounded-xl border p-3.5"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(open ? null : art.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span
                      className="mb-1 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'var(--primary-soft)',
                        color: 'var(--primary-soft-text)',
                      }}
                    >
                      {art.category}
                    </span>
                    <h3 className="break-words text-sm font-semibold">{art.title}</h3>
                    <p className="mt-0.5 break-words text-xs" style={{ color: 'var(--text-muted)' }}>
                      {art.summary}
                    </p>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleDelete(art.id)}
                        className="rounded-lg p-1.5"
                        style={{ color: 'var(--text-muted)' }}
                        aria-label={`Excluir artigo ${art.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedId(open ? null : art.id)}
                      className="rounded-lg p-1.5"
                      aria-label={open ? 'Recolher passos' : 'Expandir passos'}
                    >
                      {open ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {open && (
                  <div
                    className="mt-3 border-t pt-3 text-xs whitespace-pre-line break-words"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    {art.steps}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
