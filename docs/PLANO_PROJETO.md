# Plano do Projeto — TI Conect (MVP à Versão 1.0 Comercial)

## 1. Visão Geral e Objetivo
O **TI Conect** é uma plataforma 100% web para gerenciamento de chamados de suporte técnico em TI, voltada para empresas, escolas e instituições de pequeno e médio porte. Seu objetivo é eliminar a dependência de canais informais (mensagens pessoais, ligações e solicitações verbais), centralizando atendimento, histórico de equipamentos e indicadores gerenciais.

### Perfis de Acesso (RBAC)
- **Usuário Comum:** executa o checklist de triagem, abre tickets, envia anexos e acompanha o andamento.
- **Técnico de TI:** gerencia a fila no painel central, aplica filtros, altera status, registra observações técnicas e finaliza chamados.
- **Supervisor:** acompanha demandas e incidentes do seu setor/turno.
- **Gestor / Administrador:** administra usuários/equipamentos, analisa relatórios gerenciais e trata alertas de manutenção preventiva.

---

## 2. Stack e Escolhas de Design Inicial
- **Arquitetura:** Monorepo com separação clara entre `apps/web` (**React + TypeScript + Vite**) e `apps/api` (**Node.js + TypeScript**, API REST + camada de serviços).
- **Banco de Dados:** Relacional (PostgreSQL / Supabase ou MySQL) gerenciado via ORM tipado (Prisma ou Drizzle) com migrations versionadas.
- **UI/UX:**
  - Interface **mobile-first** e responsiva (pensada primeiro para trabalhadores abrindo chamados e acompanhando tickets pelo navegador do celular, escalando com fluidez para telas desktop da equipe de TI e gestão);
  - Padrões nativos de usabilidade mobile no navegador (safe areas, prevenção de zoom indesejado em inputs, bottom sheets/drawers com gestos fluidos e alvos de toque confortáveis);
  - Classificação visual de urgência em 5 níveis com **cor + rótulo + ícone**: Cinza (Sem urgência), Verde (Baixa), Amarelo (Média), Laranja (Alta) e Vermelho (Crítica);
  - Abertura de ticket em **Stepper de 2 etapas** (1. Checklist de Triagem → 2. Formulário de Ticket);
  - Status do chamado: `Aberto`, `Em análise`, `Em atendimento`, `Aguardando peça ou recurso`, `Finalizado` e `Cancelado`.

---

## 3. Roadmap em Etapas

### Etapa 1 — Criação do MVP (4 Sprints / 120h)
1. **Sprint 1 — Fundação e Acesso:** setup do monorepo (`apps/api` + `apps/web`), modelagem do banco com migrations/seed, autenticação segura (JWT/sessão + hash de senha) e RBAC.
2. **Sprint 2 — Cadastros Base e Triagem:** CRUD de setores, usuários e equipamentos por ID único (`CPU-001`, `IMP-002`, etc.) com histórico vinculado + tela de Checklist de Triagem (com opção de encerrar sem abrir ticket).
3. **Sprint 3 — Tickets e Painel da TI:** abertura de ticket com protocolo único, urgência por cores e upload opcional de anexo; Painel da TI com busca, filtros, alteração de status e linha do tempo de observações técnicas.
4. **Sprint 4 — Relatórios Básicos e Piloto:** dashboard inicial (abertos/finalizados, por setor, por urgência e equipamentos com mais chamados) e testes com usuários/equipamentos piloto.

### Etapa 2 — Produção (Estabilização e Recursos Avançados)
- **Alerta de Manutenção Preventiva:** regra configurável (padrão: 5+ chamados no mesmo equipamento em 30 dias).
- **Chat Emergencial:** comunicação em tempo real (WebSockets/SSE) exclusiva para chamados críticos (Vermelho), com 100% do histórico salvo no ticket.
- **Os 8 Relatórios Gerenciais:** por período, setor, equipamento, urgência, técnico, top falhas, tempo médio de atendimento (MTTR) e finalizados vs. pendentes, com exportação PDF/CSV.
- **Hardening e Deploy:** validações (Zod), proteção OWASP (CORS, CSRF, rate limit, sanitização), Docker, HTTPS, backups automáticos e logs estruturados.

### Etapa 3 — Escalonamento em Etapas
- **Onda 1 (Operacional):** gestão de SLAs por cor de urgência, filas por categoria/filial e base de conhecimento integrada à triagem.
- **Onda 2 (Técnica):** documentação OpenAPI/Swagger, cache e filas assíncronas (Redis) e anexos em Object Storage (S3/R2).
- **Onda 3 (SaaS / Multi-Tenant):** isolamento por empresa (`tenant_id`), personalização de checklist/marca por cliente e gestão de limites.

### Etapa 4 — Finalização Comercial (Versão 1.0)
- **Qualidade e Governança:** testes automatizados (unitários, integração e E2E), CI/CD via GitHub Actions, observabilidade (monitoramento de erros/uptime) e conformidade com a **LGPD** (auditoria, termos e anonimização).
- **Onboarding e Go-to-Market:** assistente de configuração inicial (importação CSV de equipamentos), documentação comercial/técnica, ambiente sandbox de demonstração e planos comerciais (Educacional/Starter, Profissional e Enterprise) com lançamento `v1.0.0`.
