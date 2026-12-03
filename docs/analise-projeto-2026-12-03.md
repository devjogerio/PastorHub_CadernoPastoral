# Análise Completa do Projeto PastorHub — 2026-12-03

Atualiza e substitui, para fins de planejamento, a análise de `2026-11-21`. Fontes: código (`src/`, `pastorhub-static/`, `android/`, `supabase/`), histórico Git (129 commits desde novembro), auditoria de segurança `2026-11-18`, análise `2026-11-21` e proposta de investimento portada no site.

---

## 1. Sumário executivo

O PastorHub é uma plataforma pastoral offline-first com IA, mantida em **duas implementações completas**:

| Dimensão | App estático (`pastorhub-static/`) | App React (`src/`) |
|---|---|---|
| Papel atual | Vitrine + demo funcional público (GitHub Pages) + painel admin completo | App produto (PWA/APK), núcleo "Caderno do Pastor" |
| Entradas | 9 shells HTML (mobile/tablet/desktop × app/usuário, site, admin) | SPA com roteador próprio (`src/app/router`) |
| Build | Sem build | Vite 6 + Tailwind 4 + PWA (precache 65 arquivos) |
| Dados | `localStorage` + fila de sync + Supabase (auth real, demo rotulado) | `offlineStorage` + `SupabaseService` |
| Testes | `check:static` (sintaxe) | Vitest — 18 arquivos / 99 testes |

**Estado geral: produto funcional em nível de demonstração avançada (MVP "boneco de alto fi"), com integrações de dinheiro/mensagem/vídeo ainda simuladas e dívida técnica conhecida e mapeada.** O caminho crítico para produção é: IA real → WhatsApp real → Meet AI real → pagamentos reais → distribuição (APK/PWA).

---

## 2. Inventário do que já está implementado

### 2.1 App estático (Caderno do Pastor + Usuário)
- 3 shells do app (`index/tablet/desktop.html`) + 3 do app do usuário (`usuario*.html`), mesmo núcleo JS/CSS via `window.APP_SHELL`.
- **Sermões**: CRUD completo, geração com IA (5 tipos, 6 tons), editor em 3 abas, status de pregação com data/local, histórico, exportação PDF (impressão A4) e TXT, busca e filtros.
- **Agenda**: compromissos, tipos, local (presencial/online/telefone), integrações de calendário (UI), lembretes via WhatsApp (compartilhamento `wa.me`).
- **Atendimentos**: fichas (aconselhamento, visitação, oração, discipulado), modalidade, busca, tabs de status.
- **Conselho (Meet AI)**: sessão com link Meet, cronômetro, transcrição **simulada** com turnos Pastor/Membro, análise de sentimentos, relatório confidencial exportável.
- **Recursos**: palestras com IA, vídeos com links, categorias.
- **Biblioteca Digital**: 12 obras clássicas, categorias com ícones, leitor/detalhe, compra e aluguel (fluxo com protocolo), amostra.
- **Versículos**: versículo do dia, rotação aleatória a cada 3 min, compartilhar WhatsApp, notificações.
- **Perfil**: dados, foto com recorte 256×256 → data URL, autenticação.
- **Configurações**: provedores de IA, RAG/base de conhecimento, tema, gestão de dados (export/limpar).
- **Offline-first**: fila de sincronização, indicadores de modo offline, sync com Supabase quando autenticado.
- **Segurança**: auth real Supabase (e-mail/Google) com fallback demo rotulado; CSP nos 8 shells; chaves de IA só no servidor (`ai-proxy`).

### 2.2 Painel administrativo (estático — referência funcional)
- **18 seções**: usuários, planos e assinaturas, **faturamento recorrente** (motor de ciclos, tolerância, bloqueio por pendência), **6 gateways** (Mercado Pago, Pagar.me, Stripe, PagSeguro, Asaas, Pix direto) com credenciais locais, **Pix recorrente** (chave, QR Code), RAG/base de conhecimento (upload, OCR, busca BM25), versículos (do dia, rotação, canais), IA (provedores, chaves no servidor), assistente/agentes, busca global, logs, feature flags, aparência (cores da marca), minha conta, config técnica.
- Contas demo (admin e usuário comum com acesso restrito), login Google UI, modo demo sinalizado.

### 2.3 Site institucional
- Proposta de investimento completa portada para página pública (hero, problema, solução, mercado, TAM/SAM/SOM, plano financeiro com gráfico, captação em tranches, FAQ, documentos).
- Documentos legíveis/imprimíveis: proposta (18 pág.), deck, ficha técnica, manual, registro técnico, ecossistema de IA, biblioteca (+comprar/alugar).
- Header fixo nas duas implementações, deploy automático via `pages.yml`.

### 2.4 App React/PWA/Capacitor
- Telas `Mobile*` (dashboard, sermões, agenda, atendimentos, notificações, recursos, busca, settings, onboarding, splash) + `SermonGenerator/Editor`, `Auth`.
- Features roteadas: `chat` (assistente), `versiculos`, `perfil`, `planos`, `configuracoes`, `admin` (resumo), `docs`, `site`.
- Libs: `supabaseService` (CRUD/auth/edge), `offlineStorage` (fila), `pdfExport`, `biblioteca` (12 obras + aquisição), `versiculos`, `chat`, `planos`, `perfil`, `armazenamento`, `sanitize`, `logger`.
- Hooks: `useAuth`, `useSermoes` (344 linhas, com fila corrigida), `useDebouncedValue`.
- PWA (workbox, precache 65) e Capacitor 8 com scripts `build:mobile` / `apk:generate`; recursos nativos em `android/app/src/main/res/`.
- Sistema de ícones padronizado (2026-11-28→12-03): Lucide no React, catálogo SVG canônico no estático, tokens sm/md/lg/xl, foco visível, `aria-hidden`, guia em `docs/sistema-icos.md`.

### 2.5 Backend Supabase
- `supabase_schema.sql` na raiz (esquema único, sem migrations versionadas).
- Edge Functions: `ai-proxy` (real — chama provedores com `Deno.env`, sem chave no cliente) e `generate-sermon` (**apenas `.ts.example`**).
- Auth e-mail/senha + Google; RLS por usuário documentada.

### 2.6 DevOps e qualidade
- CI: `check:static` (estático) + `typecheck → test → build` (React); Pages publica `pastorhub-static/`; commitlint + Husky (pre-commit e commit-msg); Dependabot, CODEOWNERS, templates.
- 129 commits desde 2026-11-01; última entrega: padronização de ícones em toda a interface (`97ea10a`).
- Documentação: guia do usuário, integração API, análise 21-11, auditoria 18-11, busca do painel, sistema de ícones.

---

## 3. Matriz funcional (status por implementação)

Legenda: ✅ completo · 🟡 parcial/simulado · ❌ ausente

| Funcionalidade | Estático | React | "Real" em produção |
|---|---|---|---|
| Sermões CRUD + histórico | ✅ | ✅ | 🟡 dados demo → Supabase quando autenticado |
| Geração de sermão com IA | 🟡 (via `ai-proxy`, protótipo com conteúdo de exemplo) | 🟡 | ❌ `generate-sermon` é `.example` |
| RAG / base de conhecimento | 🟡 (upload, OCR, BM25 no navegador) | ❌ | ❌ sem pgvector/embeddings |
| OCR (tesseract.js) | ✅ (cliente) | ❌ | 🟡 funcional, sem pipeline de servidor |
| Agenda + atendimentos | ✅ | ✅ | 🟡 |
| WhatsApp | 🟡 (links `wa.me`) | 🟡 | ❌ Cloud API real ausente |
| Meet AI (transcrição + sentimentos) | 🟡 (simulado) | ❌ | ❌ sem áudio real (`getUserMedia`/ASR) |
| Pagamentos / assinaturas | 🟡 (motor + 6 gateways em UI, credenciais locais) | 🟡 (planos UI) | ❌ nenhum gateway real |
| Bloqueio por pendência | ✅ (lógica local) | ❌ | ❌ |
| Biblioteca Digital | ✅ | ✅ (catálogo/detalhe/amostra/aquisição) | 🟡 conteúdo em domínio público ok |
| Versículos | ✅ | ✅ | ✅ (offline) |
| Autenticação | ✅ Supabase + demo rotulado | ✅ | ✅ (depende do projeto Supabase real) |
| Multi-dispositivo (nuvem) | 🟡 (fila + sync) | 🟡 | ❌ sem migrations/ciclo de dados formal |
| PWA instalável | — | 🟡 (manifest sem ícones reais) | ❌ ícones ausentes |
| APK | — | 🟡 (scripts prontos) | ❌ sem assinatura/CI de release |
| Monitoramento (Sentry/analytics) | ❌ | ❌ | ❌ |
| LGPD/termos no app | ❌ | ❌ | ❌ |

---

## 4. Dívida técnica e riscos

### Dívida (herdada da análise 21-11, ainda pendente)
1. `pastorhub-static/js/admin.js` ~2.600 linhas (limite do projeto: 250–300/módulo).
2. ~2.100 linhas de componentes React órfãos (`Dashboard`, `QuickActions`, `AtendimentosList`, `AgendaCalendar`, `Notificacoes`, `VideosLinks`, `PalestrasIA`, `AppSidebar` + teste) — `App.tsx` usa só as variantes `Mobile*` (+ exceções recém-adicionadas, reavaliar antes de remover).
3. `escapeHtml` duplicado em ~8 módulos JS.
4. Tokens `:root` repetidos nos 6+ CSS do estático (ícones já padronizados; cores ainda não).
5. `src/hooks/useSermoes.ts` 344 linhas.
6. Dependências `'*'` (`@supabase/supabase-js`, `clsx`, `tailwind-merge`) e não usadas (`react-hook-form`).
7. **Ícones PWA ausentes**: `favicon.ico`, `apple-touch-icon.png`, `mask-icon.svg`, `pwa-192x192.png`, `pwa-512x512.png` referenciados no `vite.config.mts` mas inexistentes (não há `public/`).
8. `figma-project/` fora do escopo do `CLAUDE.md`.
9. Dark mode React: classes `dark:` existem, nada alterna o tema (sem `ThemeProvider` montado).
10. `supabase_schema.sql` único na raiz, sem migrations versionadas.
11. Duplicação estrutural: toda feature nasce 2× (estático + React) — custo contínuo.

### Riscos
| Risco | Impacto | Mitigação no roadmap |
|---|---|---|
| Duas implementações divergirem | Alto | Fase F0 define React como fonte de verdade do produto; estático vira vitrine |
| Token do `gh` exposto em sessão anterior | Alto | Rotação imediata (pendente) |
| IA simulada chegar ao público | Alto | F1 antes de qualquer captação de usuário externo |
| Pagamentos UI pronta, caixa real ausente | Alto | F4 com sandbox antes de preço público |
| `generate-sermon` `.example` | Alto | F1 item 1 |
| Sem monitoramento | Médio | F6 (Sentry + logs) |
| LGPD (dado sensível: crença) | Alto | F6 (termos, consentimento, DPA, anonimização do Meet AI) |

---

## 5. Pontos fortes a preservar
- Offline-first de verdade (fila, indicadores, exportação local).
- Segurança por desenho: chave de IA nunca no cliente; CSP; sanitização (`dompurify`, `sanitize.ts`).
- Painel admin como especificação viva dos fluxos de cobrança/RAG.
- Documentação e CI disciplinados (check:static, typecheck, test, build, commitlint).
- Sistema de ícones unificado e documentado.

---

## 6. Conclusão
O projeto está pronto para sair de "demo avançada" para "beta fechado" seguindo 7 fases (F0–F6) detalhadas no roadmap. A sequência respeita dependências reais: dívida técnica e assets primeiro (F0), IA em produção (F1), canais (F2–F3), monetização (F4), distribuição (F5) e go-to-market com governança (F6).
