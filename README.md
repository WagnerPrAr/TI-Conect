# TI Conect

**Plataforma Web de Gestão de Chamados de TI**

O **TI Conect** é uma aplicação web **mobile-first** desenvolvida para centralizar e organizar demandas de suporte técnico em Tecnologia da Informação, permitindo que trabalhadores abram e acompanhem chamados direto pelo navegador do celular ou computador, substituindo canais informais por um ambiente padronizado, rastreável e orientado a indicadores.

## Principais Recursos
- **Login e Controle de Acesso (RBAC):** perfis de Usuário Comum, Técnico de TI, Supervisor e Gestor/Administrador.
- **Checklist de Triagem:** validação prévia antes da abertura do ticket para reduzir chamados desnecessários e melhorar o diagnóstico.
- **Gestão de Tickets e Urgência por Cores:** classificação em 5 níveis (Cinza, Verde, Amarelo, Laranja e Vermelho) e acompanhamento completo de status.
- **Cadastro de Equipamentos por ID Único:** vínculo de chamados a ativos específicos (`CPU-001`, `IMP-002`, etc.) com histórico de manutenção.
- **Alertas de Manutenção Preventiva, Chat Emergencial e Relatórios Gerenciais:** evolução prevista para prevenção de falhas recorrentes e apoio à tomada de decisão.

## Stack Tecnológica
- **Frontend:** React + TypeScript
- **Backend:** Node.js + TypeScript
- **Banco de Dados:** Relacional (PostgreSQL / Supabase ou MySQL)
- **Versionamento:** Git & GitHub

## Estrutura Inicial do Projeto
```text
TI-Conect/
├── apps/
│   ├── api/          # Backend Node.js + TypeScript
│   └── web/          # Frontend React + TypeScript
├── docs/
│   └── PLANO_PROJETO.md  # Roadmap completo (MVP à v1.0 comercial)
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
