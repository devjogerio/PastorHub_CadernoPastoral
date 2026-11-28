# Sistema de Ícones — PastorHub

Padrão canônico para ícones em toda a interface (site institucional, app estático, admin, usuário, docs e React).

## Princípios
- **Uma linguagem**: SVG outline 24×24, `stroke=currentColor`, `stroke-width=2`, `fill=none`, `round` caps/joins.
- **Semântico**: nome do ícone reflete função (não aparência).
- **Acessível**: decorativo `aria-hidden="true"` + `focusable="false"`; controle icon-only exige `aria-label`/texto visível.
- **Leve**: inline SVG, sem fonte de ícone, sem asset externo.

## Tamanhos (tokens)
| Token | Estático | React/Tailwind | Uso |
|---|---:|---:|---|
| `icon-sm` | 16px | `h-4 w-4` | inline, meta, botões compactos |
| `icon-md` | 20px | `h-5 w-5` | padrão |
| `icon-lg` | 24px | `h-6 w-6` | destaque/card |
| `icon-xl` | 32px | `h-8 w-8` | hero/empty/cover |

## Estático (HTML/CSS/JS)
- Catálogo/API: `pastorhub-static/js/icons.js` (canônico) e `site-icons.js` (shim compat).
- Uso: `icon('book-open','icon-sm')` → `<svg class="icon site-ico icon-sm" ... aria-hidden="true">`.
- Aliases legados suportados: `spark→sparkles`, `chat→message-circle`.
- CSS base em `styles.css`, `admin.css`, `usuario.css`, `site.css`, `docs.css`, `demo.css`, `biblioteca-acervo.css`.
- Cor herda `currentColor`; estados hover/focus/disabled vêm do componente pai (botão/link). Foco visível: `a/button:focus-visible .icon|.site-ico`.

## React
- Biblioteca: `lucide-react`.
- Padrão: `<Icon className="h-5 w-5" aria-hidden="true" />` quando decorativo.
- Botão só ícone: `<button aria-label="..."><Icon aria-hidden="true" /></button>`.
- Cor por `currentColor`/classes Tailwind; sem cores hardcoded fora da marca.

## Adicionar ícone
1. Estático: incluir path no `ICONS` de `js/icons.js` (e manter `site-icons.js` sincronizado/shim).
2. React: importar de `lucide-react`; se dado usa nome, mapear em helper (ex.: `ModuloIcon`, `IconeLivro`).
3. Atualizar doc se novo token/semântica.

## Checklist
- [ ] nome semântico
- [ ] tamanho por token
- [ ] `aria-hidden` em decorativo
- [ ] `aria-label` em controle icon-only
- [ ] contraste/foco visível
- [ ] sem emoji como ícone de UI
