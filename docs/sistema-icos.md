# Sistema de Ícones — Site Institucional PastorHub

Data: 2026-11-28 · Escopo: site institucional (versões estática e React).

## Ícone canônico

- SVG outline 24×24 · stroke `currentColor` · stroke-width 2 · fill `none` · caps/joins round.
- Estático: `window.SiteIcons.svg(name, cls)` em `pastorhub-static/js/site-icons.js` → `<svg class="site-ico [icon-sm|icon-lg]">`.
- React: componentes `lucide-react` com `className` Tailwind de tamanho.

## Tokens de tamanho

| Contexto | Estático | React |
|---|---|---|
| Padrão | `.site-ico` = 1em | Lucide `h-5 w-5` (20px) |
| Pequeno | `.site-ico.icon-sm` = .75em | Lucide `h-3.5 w-3.5` (14px) |
| Grande | `.site-ico.icon-lg` = 1.33em | Lucide `h-6 w-6` (24px) / `h-4 w-4` (16px) |

- Mapeamento interno: `SIZES = { sm: '16', md: '24', lg: '32', xl: '40' }` (px) · chave derivada da classe (`icon-sm|md|lg`).
- Containers escalonáveis: `.f-icon` (46px), `.fc-icon`, `.strip-icon`, `.doc-icon`, `.int-ico`, `.moat-ico`.

## Catálogo canônico (vocabulário semântico)

`book`, `menu`, `home`, `grid`, `users`, `library`, `video`, `bell`, `spark`, `stethoscope`, `chat`, `brain`, `bot`, `credit`, `lock`, `cart`, `shield`, `lightbulb`, `file`, `monitor`, `download`, `search`, `check`, `play`, `clock`, `pin`, `chart`, `mail`, `calendar`, `alert`, `plus`, `arrow`, `phone`, `user`, `heart`, `zap`, `package`, `dot`.

Semântica mínima usada no site: `spark` (geração IA), `stethoscope` (IA clínica), `chat` (WhatsApp), `calendar` (agenda), `video` (Meet), `bot` (IA), `brain` (análise), `credit` (billing), `library` (acervo), `lock` (segurança), `file`/`monitor` (documentos), `shield` (vantagem competitiva), `dot` (status online), `lightbulb` (insight), `heart` (rodapé), `menu`/`home`/`grid`/`users`/`bell`/`book`/`video` (mock/navegação).

## Estados

- Decorativo: `aria-hidden="true"` (estático no SVG; React via prop nos componentes Lucide).
- Interativo: nav por âncora/link com foco visível (`a:focus-visible` / `a:focus-visible .site-ico`).
- Hover/active: cor via `currentColor`; sem transform nos ícones decorativos.

## Responsivo

- Tamanhos via `em` (estático) ou utilitários Tailwind (React); containers escalonáveis por fonte.

## Otimização

- SVG inline, `stroke="currentColor"`, sem sprite, sem fontes de ícone, sem assets externos.

## Como adicionar

1. Estático: adicionar path em `PATHS` de `pastorhub-static/js/site-icons.js`.
2. React: usar componente Lucide equivalente + registrar em `MODULE_ICONS` (`src/features/site/SitePage.tsx`) quando aplicável a módulo de dados.
3. Dados: atualizar `icone` em `src/features/site/investidor.ts` e `pastorhub-static/js/investidor.js` com nome canônico.

## Fases concluídas

- Catálogo canônico unificado (estático `SiteIcons` + React `lucide`).
- Tokens de tamanho canônicos (`.site-ico`, `icon-sm/lg`).
- Migração de todos os ícones do site institucional para o vocabulário canônico (sem emojis no escopo).
- Estados de foco e `aria-hidden` preservados.
