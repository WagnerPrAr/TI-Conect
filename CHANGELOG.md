# Changelog — TI Conect

Todas as mudanças relevantes deste projeto seguem o versionamento semântico.

## [1.0.0] - 2026-12-09 — Release Comercial

### Etapa 4 — Multi-Tenant, Onboarding, LGPD & Empacotamento v1.0.0
- Arquitetura **Multi-Tenant (`Organization`)** com isolamento estrito por `organizationId` em rotas, consultas, stream SSE e chaves compostas no Prisma (`sector`, `equipment`, `ticket`).
- Cadastro self-service de empresas (`POST /auth/register-organization`) com seleção de plano (`STARTER`, `PRO`, `ENTERPRISE`).
- **Assistente de Onboarding em 3 passos** (`OnboardingWizard`) com tema padrão, limite configurável de alerta preventivo e **importação CSV em lote de equipamentos** (`POST /equipments/import`).
- **Conformidade LGPD:** modal de Termos de Uso & Privacidade (`LgpdModal`), trilha de auditoria (`AuditLog` / `GET /audit-logs`) e anonimização irreversível de ex-colaboradores (`POST /users/:id/anonymize`).
- Documentação de sistema de design ([DESIGN.md](DESIGN.md)) e suíte com 11 testes automatizados.

### Etapa 3 — SLAs, Tempo Real (SSE) e Base de Conhecimento
- Motor de **SLA por urgência** (`src/lib/sla.ts`), registro de `firstResponseAt`, badge de SLA em tempo real e conformidade nos relatórios e CSV.
- **Server-Sent Events (`GET /events`)** com EventBus tipado, sino de notificações ao vivo e atualização instantânea da fila e Chat Emergencial.
- **Base de Conhecimento (FAQ)** (`/knowledge`) integrada diretamente à Etapa 1 do Checklist de Triagem.

### Etapa 2 — Produção, Admin, Docker & CI
- Hardening OWASP (headers de segurança, rate limit no login, validação de imagem base64 bloqueando SVG, revalidação de conta ativa no JWT).
- CRUD administrativo de **Usuários e Setores** (`GET/POST/PATCH /users`, `POST/DELETE /sectors`).
- Containerização com **Docker Compose** (PostgreSQL 16 + Fastify API + Nginx) e pipeline **GitHub Actions CI**.

### Sprints 1 a 4 — MVP Funcional
- Monorepo TypeScript (`apps/api` Fastify + Prisma + JWT / `apps/web` React 19 + Vite + Tailwind v4).
- Sistema de **4 temas** por CSS tokens (*Índigo & Ardósia* padrão + *Azul Marinho*, *Grafite* e *Verde-Petróleo*).
- Login RBAC (4 perfis), Checklist de Triagem em 2 etapas, cadastro/histórico de equipamentos, Painel Técnico com drawer/status/observações/Chat Emergencial, Painel Gerencial personalizável com 8 relatórios, exportação CSV e alertas preventivos (5+ chamados em 30 dias).
