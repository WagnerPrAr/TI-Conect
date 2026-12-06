# TI Conect

**Plataforma Web de Gestão de Chamados de TI**

O **TI Conect** é uma aplicação web **mobile-first** desenvolvida para centralizar e organizar demandas de suporte técnico em Tecnologia da Informação, permitindo que trabalhadores abram e acompanhem chamados direto pelo navegador do celular ou computador, substituindo canais informais por um ambiente padronizado, rastreável e orientado a indicadores.

## Principais Recursos
- **Login e Controle de Acesso (RBAC):** perfis de Usuário Comum, Técnico de TI, Supervisor e Gestor/Administrador.
- **Checklist de Triagem:** validação prévia antes da abertura do ticket para reduzir chamados desnecessários e melhorar o diagnóstico.
- **Gestão de Tickets e Urgência por Cores:** classificação em 5 níveis (Cinza, Verde, Amarelo, Laranja e Vermelho) e acompanhamento completo de status.
- **Cadastro de Equipamentos por ID Único:** vínculo de chamados a ativos específicos (`CPU-001`, `IMP-002`, etc.) com histórico de manutenção.
- **Alertas de Manutenção Preventiva, Chat Emergencial e Relatórios Gerenciais:** evolução prevista para prevenção de falhas recorrentes e apoio à tomada de decisão.

## Stack Tecnológica (Fechada)
- **Frontend (`apps/web`):** React 19 + TypeScript + Vite + Tailwind CSS v4 + Zustand + Sonner + Lucide Icons (**Inter** + **JetBrains Mono**, mobile-first com 4 temas via CSS tokens)
- **Backend (`apps/api`):** Node.js + TypeScript + Fastify + Zod + JWT + bcryptjs
- **Banco de Dados:** Prisma ORM (SQLite em dev local para agilidade; pronto para PostgreSQL / Supabase em produção)
- **Versionamento:** Git & GitHub

## Como Rodar Localmente (Sprint 1)
```bash
# 1. Instalar dependências do monorepo
npm install

# 2. Copiar variáveis de ambiente da API (se ainda não existir)
cp apps/api/.env.example apps/api/.env

# 3. Criar banco de dados e popular usuários/chamados de teste
npm run db:setup

# 4. Rodar API (porta 3333) e Web (porta 5173) em terminais separados
npm run dev:api
npm run dev:web
```

**Usuários de demonstração (senha `123456`):**
- Colaborador: `carlos@ticonect.local`
- Técnico de TI: `tecnico@ticonect.local`
- Supervisor: `supervisor@ticonect.local`
- Gestor / Admin: `gestor@ticonect.local`

## Estrutura do Projeto
```text
TI-Conect/
├── apps/
│   ├── api/          # Backend Fastify + TypeScript + Prisma
│   └── web/          # Frontend React + TypeScript + Vite (mobile-first)
├── docs/
│   ├── PLANO_PROJETO.md
│   └── ROTEIRO_APRESENTACAO_VIDEO.md
├── package.json      # Monorepo npm workspaces
├── .gitignore
└── README.md
```

## Planejamento
Consulte [docs/PLANO_PROJETO.md](docs/PLANO_PROJETO.md) para a arquitetura, design inicial e roadmap completo do MVP até a versão 1.0 comercial.

## Autores
- Alexandre Olivera Fernandino
- Rafael Duarte da Silva
- Samuel Augusto Avelar Almeida
- Wagner Pereira de Araújo

*SENAI — Sete Lagoas (2026)*
