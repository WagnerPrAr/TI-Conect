# TI Conect — Design System (`DESIGN.md`)

> Regras visuais e de experiência consolidados para manter consistência entre o uso **mobile-first** (colaboradores no navegador do celular) e os painéis desktop da TI e Gerência.

---

## 1. Diretriz Mobile-Native & Ergonomia
1. **Viewport e teclado:** `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />`, garantindo adaptação automática de altura (`100dvh`) quando o teclado do celular abre.
2. **Prevenção de zoom no iOS:** Todos os `input`, `textarea` e `select` usam `font-size: 16px` no mínimo.
3. **Alvos de toque confortáveis:** Botões e controles utilizam `touch-action: manipulation`, `-webkit-tap-highlight-color: transparent`, `user-select: none` apenas em controles (nunca em texto de conteúdo) e feedback tátil em `:active`.
4. **Safe areas:** Barras fixas superiores e inferiores usam `env(safe-area-inset-top)` e `env(safe-area-inset-bottom)`.
5. **Anti-overflow em telas estreitas (320px–375px):** Containers flexíveis internos usam `min-w-0` e `break-words` (ou `break-all` em e-mails/IDs longos) para evitar rolagem horizontal indesejada.

---

## 2. Tipografia
- **Interface & Tabelas:** `Inter` com `font-feature-settings: "tnum" 1` (números tabulares alinhados em KPIs, relatórios e contadores de SLA).
- **Códigos Técnicos:** `JetBrains Mono` aplicada via `.font-mono-code` exclusivamente em protocolos (`#TC-0482`), IDs de equipamentos (`CPU-014`, `IMP-002`) e ações de auditoria.

---

## 3. Sistema de Temas por Tokens (`data-theme`)
A interface troca de paleta sem alterar layout, espaçamento ou hierarquia:

| Tema | Token | Primária (`--primary`) | Fundo (`--bg`) | Topbar (`--topbar-bg`) |
| :--- | :--- | :--- | :--- | :--- |
| **Índigo & Ardósia** *(Padrão)* | `indigo` | `#4F46E5` | `#F9FAFB` | `#FFFFFF` |
| **Azul Marinho Institucional** | `navy` | `#0EA5E9` | `#F1F5F9` | `#1E3A5F` |
| **Grafite Minimalista** | `graphite` | `#18181B` | `#FAFAFA` | `#FFFFFF` |
| **Verde-Petróleo Industrial** | `teal` | `#0F766E` | `#F4F7F6` | `#FFFFFF` |

---

## 4. Semântica Fixa de Urgência (5 Níveis)
As 5 cores de urgência **nunca mudam entre temas** e são sempre acompanhadas por **ícone + rótulo textual** (acessibilidade WCAG):

| Nível | Cor / Hex | Uso |
| :--- | :--- | :--- |
| **Crítica** | Vermelho (`#DC2626`) | Parada coletiva/servidor — habilita **Chat Emergencial** (SLA 15m resposta / 2h solução). |
| **Alta** | Laranja (`#EA580C`) | Parada de posto individual/equipamento-chave (SLA 1h / 8h). |
| **Média** | Amarelo (`#CA8A04`) | Impacto parcial sem paralisar o setor (SLA 4h / 24h). |
| **Baixa** | Verde (`#16A34A` / `#22C55E`) | Problema leve com contorno simples (SLA 8h / 48h). |
| **Sem urgência** | Cinza (`#64748B`) | Dúvidas ou solicitações futuras programáveis (SLA 24h / 72h). |
