# TI Conect

**Plataforma Web de Gestão de Chamados de TI**

O **TI Conect** é uma aplicação web **mobile-first** desenvolvida para centralizar e organizar demandas de suporte técnico em Tecnologia da Informação, permitindo que trabalhadores abram e acompanhem chamados direto pelo navegador do celular ou computador, substituindo canais informais por um ambiente padronizado, rastreável e orientado a indicadores.

## Principais Recursos (v1.0.0)
- **Arquitetura Multi-Tenant (SaaS):** isolamento estrito por empresa (`Organization`), cadastro self-service (`POST /auth/register-organization`) e planos (`Starter`, `Profissional`, `Enterprise`).
- **Assistente de Onboarding & Importação CSV:** configuração guiada em 3 passos com limite preventivo personalizável e importação em lote de equipamentos.
- **Login e Controle de Acesso (RBAC):** perfis de Usuário Comum, Técnico de TI, Supervisor e Gestor/Administrador.
- **Gestão Administrativa & LGPD:** CRUD de Usuários e Setores, anonimização irreversível de ex-colaboradores, trilha de auditoria (`AuditLog`) e Termos de Uso / Privacidade.
- **Checklist de Triagem + Base de Conhecimento (FAQ):** soluções rápidas pesquisáveis antes da abertura do ticket para reduzir chamados desnecessários e melhorar o diagnóstico.
- **Gestão de Tickets, Urgência por Cores e SLA:** classificação em 5 níveis (Cinza, Verde, Amarelo, Laranja e Vermelho) com metas de resposta/resolução e acompanhamento em tempo real.
- **Notificações em Tempo Real (SSE):** sino de eventos ao vivo, atualização automática da fila e Chat Emergencial instantâneo em chamados críticos.
- **Cadastro de Equipamentos por ID Único:** vínculo de chamados a ativos específicos (`CPU-001`, `IMP-002`, etc.) com histórico de manutenção.
- **Painel Gerencial Personalizável e Alertas Preventivos:** os 8 relatórios gerenciais, conformidade de SLA, exportação CSV e alertas automáticos configuráveis.

## Stack Tecnológica (Fechada)
- **Frontend (`apps/web`):** React 19 + TypeScript + Vite + Tailwind CSS v4 + Zustand + Sonner + Lucide Icons (**Inter** + **JetBrains Mono**, mobile-first com 4 temas via CSS tokens)
- **Backend (`apps/api`):** Node.js + TypeScript + Fastify + Zod + JWT + bcryptjs + Hardening OWASP
- **Banco de Dados:** Prisma ORM (SQLite em dev local para agilidade; PostgreSQL em produção via Docker)
- **Qualidade & Infra:** Testes automatizados (`node:test`), Docker Compose (PostgreSQL + API + Nginx) e GitHub Actions CI

## Como Rodar Localmente (Dev)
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

# 5. Executar build completo e testes automatizados da API (11 testes)
npm run build
npm test
```

## Como Rodar em Produção (Docker + PostgreSQL)
```bash
docker compose up --build -d
# Web (Nginx): http://localhost:8080
# API (Fastify): http://localhost:3333
```

**Usuários de demonstração (senha `123456`):**
- Colaborador: `carlos@ticonect.local`
- Técnico de TI: `tecnico@ticonect.local`
- Supervisor: `supervisor@ticonect.local`
- Gestor / Admin: `gestor@ticonect.local`

## Demonstração Interativa (GitHub Pages)

O projeto possui um modo de demonstração estática (`VITE_DEMO_MODE=true`) para visualização direta no GitHub Pages sem servidor externo, simulando autenticação, chamados, triagem, chat, alertas e relatórios em `localStorage`:

- **URL do GitHub Pages:** `https://wagnerprar.github.io/TI-Conect/`
- **Build estático para GitHub Pages:**
```bash
npm run build:pages --workspace=apps/web
```

## Estrutura do Projeto
```text
TI-Conect/
├── .github/workflows/ci.yml  # Pipeline CI (build + testes automatizados)
├── apps/
│   ├── api/                  # Backend Fastify + TypeScript + Prisma + Dockerfile
│   └── web/                  # Frontend React + TypeScript + Vite + Nginx + Dockerfile
├── docs/
│   ├── PLANO_PROJETO.md
│   └── ROTEIRO_APRESENTACAO_VIDEO.md
├── CHANGELOG.md              # Histórico de versões até v1.0.0
├── DESIGN.md                 # Design System (temas, tokens, SLA, mobile-native)
├── docker-compose.yml        # Orquestração PostgreSQL + API + Web
├── package.json              # Monorepo npm workspaces
├── .gitignore
└── README.md
```

## Documentação Complementar
- [docs/PLANO_PROJETO.md](docs/PLANO_PROJETO.md) — arquitetura, design inicial e roadmap do MVP à v1.0 comercial.
- [DESIGN.md](DESIGN.md) — diretrizes visuais mobile-first, 4 temas e semântica fixa de urgência.
- [CHANGELOG.md](CHANGELOG.md) — histórico de entregas até a versão `v1.0.0`.
- [docs/ROTEIRO_APRESENTACAO_VIDEO.md](docs/ROTEIRO_APRESENTACAO_VIDEO.md) — roteiro para apresentação em vídeo.

## Autores
- Alexandre Olivera Fernandino
- Rafael Duarte da Silva
- Samuel Augusto Avelar Almeida
- Wagner Pereira de Araújo

*SENAI — Sete Lagoas (2026)*
