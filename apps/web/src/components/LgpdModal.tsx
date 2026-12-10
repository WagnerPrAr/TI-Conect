import { useEffect } from 'react';
import { ShieldCheck, X } from 'lucide-react';

interface LgpdModalProps {
  onClose: () => void;
}

export function LgpdModal({ onClose }: LgpdModalProps) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="safe-bottom max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border p-5 sm:rounded-2xl"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lgpd-title"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 shrink-0" style={{ color: 'var(--primary)' }} />
            <h2 id="lgpd-title" className="text-base font-bold">
              Termos de Uso &amp; Privacidade (LGPD)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border p-1.5"
            style={{ borderColor: 'var(--border)' }}
            aria-label="Fechar janela de privacidade"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          <div
            className="rounded-xl border p-3"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
          >
            <strong className="mb-1 block text-xs" style={{ color: 'var(--text)' }}>
              1. Finalidade Operacional
            </strong>
            Os dados cadastrados no TI Conect (nome, e-mail corporativo, setor, turno e registros de
            chamados) são utilizados exclusivamente para gestão de suporte técnico, controle de SLA
            e histórico de manutenção de equipamentos da sua organização.
          </div>

          <div
            className="rounded-xl border p-3"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
          >
            <strong className="mb-1 block text-xs" style={{ color: 'var(--text)' }}>
              2. Isolamento Multi-Tenant &amp; Auditoria
            </strong>
            Cada empresa possui ambiente logicamente isolado. Ações administrativas sensíveis
            (criação de contas, alteração de perfis, importações em lote, exportação de relatórios e
            anonimização) são registradas em trilha de auditoria.
          </div>

          <div
            className="rounded-xl border p-3"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
          >
            <strong className="mb-1 block text-xs" style={{ color: 'var(--text)' }}>
              3. Retenção e Direito à Anonimização
            </strong>
            O histórico técnico dos equipamentos é preservado para fins de manutenção preventiva.
            Quando um colaborador é desligado, o administrador pode executar a{' '}
            <strong>Anonimização LGPD</strong> diretamente no painel de usuários, removendo nome e
            e-mail identificáveis de forma irreversível e bloqueando o acesso.
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-xl px-4 py-3 text-xs font-semibold text-white"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          Entendi
        </button>
      </section>
    </div>
  );
}
