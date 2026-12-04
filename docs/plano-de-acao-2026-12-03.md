# Plano de Ação PastorHub — 2026-12-03

Como executar o roadmap fase por fase. Cada etapa lista: **objetivo → tarefas (arquivos) → validação → critério de aceite → esforço**. Fluxo de trabalho por tarefa no fim do documento.

Legenda de esforço: P = meio período · M = 1–2 dias · G = 3–5 dias · XG = 1–2 semanas.

---

## Etapa F0 — Higiene, assets e dívida técnica

### F0.1 Segurança imediata (P)
- Rotacionar o token `gh` exposto em sessão anterior (GitHub → Settings → Developer settings → Tokens; atualizar credenciais locais).
- **Aceite:** token antigo revogado; push/pull funcionando com o novo.
- **Validação:** `git push origin main` OK.

### F0.2 `public/` + ícones PWA (M)
- Criar `public/`: `favicon.ico`, `apple-touch-icon.png` (180×180), `mask-icon.svg`, `pwa-192x192.png`, `pwa-512x512.png` (logo da marca `#002645`/`#95C121`).
- **Arquivos:** `public/*` (novo), `vite.config.mts` (conferir referências).
- **Validação:** `npm run build` → `dist/` contém os ícones; DevTools → Application → Manifest sem erros.
- **Aceite:** PWA instalável no Chrome (prompt de instalação funciona).

### F0.3 Dependências (P)
- Fixar `@supabase/supabase-js`, `clsx`, `tailwind-merge` (remover `*`); remover `react-hook-form` se `grep` confirmar desuso.
- **Validação:** `npm run typecheck && npm test && npm run build`.

### F0.4 Órfãos React (M)
- Auditar contra `App.tsx`/`Mobile*` atuais; remover os não referenciados + teste órfão. `SermonItem` e `figma/` avaliar caso a caso.
- **Validação:** `npm run typecheck && npm test && npm run build` verdes; `grep` sem imports mortos.

### F0.5 Helper único de escape (M)
- Criar `pastorhub-static/js/utils.js` com `escapeHtml`/`esc` global; trocar nos ~8 módulos; carregar antes dos demais nos 9 shells.
- **Validação:** `npm run check:static`; smoke dos 4 shells no navegador (sem erros de console).

### F0.6 `admin.js` em módulos (XG)
- Extrair domínios já existentes (`admin-planos.js`, `admin-vers.js`, `admin-ai.js`, `admin-biblioteca.js`, `admin-busca*.js`) e criar `admin-usuarios.js`, `admin-financeiro.js`, `admin-config.js`, `admin-logs.js`; `admin.js` vira orquestrador ≤ 300 linhas.
- **Validação:** `check:static` + smoke das 18 seções no navegador (chrome devtools, console limpo).

### F0.7 `useSermoes` menor (M)
- Mover persistência para `lib/offlineStorage`/`supabaseService` já existentes; hook fica só com estado/derivados.
- **Validação:** `npm test` (manter 99+ verdes, ajustar testes do hook).

### F0.8 Dark mode React (M)
- Montar `ThemeProvider` (`next-themes`) em `main.tsx`; classe `dark` no `<html>`; revisar `ui/sonner.tsx`.
- **Validação:** alternância manual em Configurações; sem flash no load.

### F0.9 Migrations versionadas (M)
- Criar `supabase/migrations/0001_init.sql` a partir de `supabase_schema.sql`; documentar no README do supabase.
- **Validação:** aplicar em projeto Supabase de teste (SQL editor/CLI) sem erro.

### F0.10 `figma-project/` (P)
- Decidir: documentar no `CLAUDE.md` §7 ou mover para `pastorhub-static/docs/`. Executar decisão.

**Definição de pronto F0:** itens F0.1–F0.10 concluídos; CI verde; PWA instalável; zero órfãos; `admin.js` ≤ 300 linhas.

---

## Etapa F1 — IA em produção

### F1.1 `generate-sermon` real (G) — [x] código pronto (deploy/secrets pendentes)
- Implementar `supabase/functions/generate-sermon/index.ts` (base: `.ts.example`): entrada `{texto, tema, tipo, publico, tom}`, prompt por tipo/tom, saída JSON estruturado, timeout, custo logado.
- Secrets: `OPENAI_API_KEY` etc. via `supabase secrets set`; nada no cliente.
- **Validação:** `supabase functions serve` + curl; depois app React gerando sermão real.
- **Aceite:** sermão real nas 5 combinações de tipo × tom; custo/sermão registrado < R$ 0,05 (gpt-4o-mini).

### F1.2 Integração cliente (M) — [x] concluído (React + estático, smoke ok)
- React `SermonGenerator` → chamar Edge (via `supabaseService`), estados loading/erro/retry, fair-use por plano (contagem local + server).
- Estático `js/ai.js` → mesma Edge.
- **Validação:** teste e2e manual nos dois alvos; `npm test` com novos testes do serviço.

### F1.3 RAG real (G) — [x] código pronto (migração 0003 + rag-ingest/rag-search + busca híbrida)
- Extensão pgvector no Supabase; tabela `documentos_chunks(embedding vector(768))`; Edge `rag-ingest` (upload `.md/.pdf` → chunk → embedding) e busca híbrida.
- Painel admin (estático) passa a enviar para o servidor; OCR assíncrono com fila simples.
- **Validação:** perguntas no assistente respondem com citações `[1][2]`; busca BM25 (client) continua como fallback offline.

### F1.4 Guardrails (P) — [x] concluído (banners, marcação, watermark, política no prompt)
- Revisão obrigatória pelo pastor (banner), watermark no PDF, política de conteúdo no prompt.
- **Aceite:** nenhum conteúdo sai do app sem revisão explícita.

**Definição de pronto F1:** geração real + RAG com fontes + custo medido, nos dois alvos.

---

## Etapa F2 — WhatsApp real (WPPConnect self-hosted)

> A Meta Cloud API oficial foi trocada pelo **WPPConnect Server** (self-hosted,
> REST sobre WhatsApp Web) para colocar lembretes no ar sem depender de aprovação
> de templates. Setup e operação: `docs/whatsapp-wppconnect.md`.

### F2.1 Setup WPPConnect (P, administrativo/manual)
- [x] Documentar Docker + `.env` (`SECRET_KEY`, `WEBHOOK_URL`, `WEBHOOK_ALLOWED_URLS`, volume de sessão) e secrets da Edge — `docs/whatsapp-wppconnect.md`.
- [ ] Subir a instância, parear o número por QR e cadastrar os secrets (`WPPCONNECT_URL`, `WPPCONNECT_SECRET`, `WPP_WEBHOOK_SECRET`).

### F2.2 Envio server-side (G)
- [x] Edge `whatsapp` (fila + retry/backoff + idempotência) e `whatsapp-webhook` (ACK/confirmação), token via secrets, nunca na URL do cliente.
- [x] Migração `0004_whatsapp_wppconnect.sql` (`whatsapp_envios`, `whatsapp_optout`, `atendimentos.telefone`/`confirmado_em`, RLS).
- **Validação:** envio real para número de teste; webhook de status atualiza entrega (manual).

### F2.3 Agendador e confirmações (M)
- [x] `agendar-hoje`/`processar` com janela em `America/Sao_Paulo`, chave `<atendimento>:lembrete:<dia>` e cron `pg_cron`/`pg_net` documentado.
- [x] Webhook de resposta do membro (`1`/`sim`/`confirmo`) grava `confirmado_em`; `sair`/`parar` grava opt-out e cancela a fila.
- [x] Painel: conexão/QR, templates, log de envios, opt-out e envio avulso; app React ganhou botão de lembrete por atendimento.
- **Aceite (manual):** lembrete real → confirmação refletida no app (estático e React).

---

## Etapa F3 — Meet AI real

### F3.1 Áudio + ASR (XG) — concluído no código (2026-12-04)
- [x] `getUserMedia`/`MediaRecorder` na tela `MeetPage` (até 15 min, timer, parada automática, fallback para transcrição colada).
- [x] Upload em uma requisição base64 para a Edge `meet-ai`; ASR `whisper-1` em pt-BR com diarização aproximada (turnos Pastor/Membro/indefinido).
- **Validação manual pendente:** sessão de 10 min transcrita com turnos coerentes (exige deploy + `OPENAI_API_KEY`).

### F3.2 Análise e relatório (G) — concluído no código (2026-12-04)
- [x] Edge `meet-ai`: resumo, sentimento, score, picos, orientações, encaminhamentos e risco; piso de segurança por palavras-chave.
- [x] Histórico em `meet_sessoes` com retenção (`expira_em`), exclusão pelo pastor e fair-use por plano (offline 0 · premium 2 · igreja 5/dia).
- [x] Exportação TXT e PDF (HTML A4) reais na tela; relatório marcado como confidencial.
- **Aceite:** relatório confidencial gerado e exportado; consentimento gravado por sessão (LGPD).

### F3.3 Privacidade (P) — concluído no código (2026-12-04)
- [x] Aviso de gravação, opt-in por sessão (`consentimento` obrigatório na Edge e no banco), retenção configurável (1–3650 dias, padrão 90).
- [x] Áudio não é persistido; exclusão definitiva via `excluir` e limpeza opcional por `pg_cron`.
- **Deploy manual:** `supabase db push` (0001→0005), `supabase secrets set OPENAI_API_KEY`, `supabase functions deploy meet-ai`.
- Documentação: `docs/meet-ai.md`.

---

## Etapa F4 — Pagamentos reais

### F4.1 Gateway (P, decisão) → F4.2 Webhooks e ciclo (G) — concluído no código (2026-12-04)
- [x] **Os dois gateways suportados pela mesma Edge**: Asaas (Pix/boleto/cartão, sandbox próprio) e Mercado Pago (Pix à via `/v1/payments` e cartão recorrente via `/preapproval`); escolha feita no checkout do app.
- [x] Edges: `pagamentos` (status, assinar, cobrancas, cancelar, relatorio, **ciclo** — recorrência + bloqueio/desbloqueio server-side) e `pagamentos-webhook` (idempotente por `pagamentos_eventos`, token de URL, `asaas-access-token` e HMAC do `x-signature` do MP).
- [x] Migração `0006_pagamentos.sql`: `assinaturas`, `pagamentos_cobrancas`, `pagamentos_eventos` (RLS por usuário; webhook só com service role).
- [x] Credenciais em secrets do servidor (`ASAAS_API_KEY[_SANDBOX]`, `ASAAS_ENV`, `MERCADOPAGO_ACCESS_TOKEN`, `PAG_WEBHOOK_SECRET`); preços autoritativos em `TABELA_PRECOS`.
- [x] Checkout React em `PlanosPage`: gateway, Pix/cartão, CPF/CNPJ (Asaas), QR Pix/copiar/URL; fallback local quando não há backend.
- [x] Fluxos: upgrade/downgrade (assinar reusa a assinatura), atrasada → bloqueada após tolerância (7 d), regularização pelo webhook, cancelamento.
- **Validação manual pendente:** sandbox Asaas (assinatura → recebimento → webhook → ciclo → bloqueio) e Mercado Pago (Pix + preapproval); exige deploy + secrets.
- Documentação: `docs/pagamentos.md`.

### F4.3 Relatórios (M) — parcial
- [x] Resumo real no admin (aba Financeiro): total, MRR, inadimplentes, por status.
- [ ] Conciliação detalhada e exportação CSV.

---

## Etapa F5 — Distribuição

### F5.1 PWA produção (P) — concluído (2026-12-04)
- [x] Update toast do service worker: `registerType: 'prompt'` + componente `AtualizacaoPwa` (`virtual:pwa-register/react`).
- [x] Install prompt customizado: banner "Instalar PastorHub" (`beforeinstallprompt`), dispensável com persistência.

### F5.2 APK assinado (G) — infra pronta (2026-12-04)
- [x] `tools/apk-version.mjs` gera `android/version.properties` (versionCode = nº de commits; versionName = `pkg-<sha>`); Gradle lê o arquivo.
- [x] Corrigida chave `}` sobrando em `android/app/build.gradle` (build release era inválido).
- [x] Workflow `apk.yml`: artefato debug em tags `v*`/dispatch; release assinado a partir dos secrets (`ANDROID_KEYSTORE_B64`, senhas, alias).
- **Validação manual pendente:** keystore gerado + secrets no GitHub → rodar `gh workflow run apk.yml -f release=true` → instalar o APK e testar login Supabase no device.

### F5.3 Play Store (P, administrativo + M técnico)
- [ ] Conta dev, ficha pt-BR, política de privacidade, trilha interna → fechada — checklist completo em `docs/distribuicao.md`.
- [ ] Deep links WhatsApp → app (assetlinks) e onboarding de 1ª execução.

---

## Etapa F6 — Go-to-market e governança

### F6.1 Beta fechado (contínuo, a partir de ~S12) — infra pronta (2026-12-04)
- [x] Lista de espera no site: seção `#beta` com formulário (honeypot + validação) → Edge pública `beta` → `beta_inscricoes` (migração 0007; leitura para admins via RLS).
- [x] Canal de feedback: links diretos (WhatsApp/e-mail) na própria seção.
- [x] Métricas de uso mínimas: usuários/novos 30d, MRR, churn, custo de IA no painel (Edge `admin-relatorios` → aba Relatórios).
- [ ] Manual: curadoria/convites da primeira turma (20–50 pastores) e resposta aos inscritos.

### F6.2 LGPD (M) — concluído (2026-12-04)
- [x] **Termos de Uso** (`docs/termos-de-uso.html`) e **Política de Privacidade** (`docs/politica-privacidade.html`) publicados, linkados no rodapé do site e no cadastro.
- [x] Consentimento obrigatório no onboarding (checkbox no `Auth`, registrado em `aceitou_termos`/`aceitou_termos_em` no user_metadata).
- [x] DPA/operadores documentados por provedor (Supabase, OpenAI, Asaas/MP, WPPConnect self-hosted) na Política de Privacidade.
- [x] Anonimização/agregação: métricas apenas com contagens/custos, nunca conteúdo.

### F6.3 Observabilidade (M) — parcial (2026-12-04)
- [x] Logs estruturados nas Edges (`_shared/logs.ts`, JSON uma-linha) e alerta de custo de IA com limite (`ALERTA_CUSTO_IA_BRL`, padrão R$ 200) + série diária no admin.
- [x] Alertas no painel: custo ≥ 70%/100%, inadimplência, falhas de WhatsApp > 10/30d.
- [ ] Sentry (React + Edge): instruções prontas em `docs/observabilidade.md`; ligar quando houver DSN.
- [ ] Alerta externo (cron → Slack/WhatsApp) para webhook falho.

### F6.4 Comercial (M) — concluído (2026-12-04)
- [x] Página de planos com checkout real (F4: Asaas/Mercado Pago).
- [x] SEO no site institucional: meta OG/Twitter/canonical, `robots.txt` e `sitemap.xml`.
- [ ] Manual: atualizar materiais da proposta (deck/proposta) com as fases entregues.

---

## Fluxo de trabalho por tarefa (rotina)

1. **Antes:** ler a tarefa; se tocar UI, declarar alvo (React `src/` ou estático) e carregar skills (`brainstorming` → `writing-plans` para features novas; TDD para código).
2. **Executar:** TDD quando houver lógica; commits pequenos e Convencionais (≤100 chars); Husky valida (`check:static` + commitlint).
3. **Validar sempre:** `npm run check:static && npm run typecheck && npm test && npm run build`.
4. **UI:** smoke no navegador nas 3 larguras (375/820/1280), console limpo, sem overflow; site/admin/app usuários quando estático.
5. **Fechar:** atualizar checkbox da fase aqui e no roadmap; push; conferir `pages.yml` se `pastorhub-static/` mudou.

## Definição de Pronto global (DoD)
- [ ] Testes/typecheck/build verdes
- [ ] Sem segredos no cliente; CSP respeitada
- [ ] a11y: `aria-hidden` decorativo, foco visível, rótulos em icon-only
- [ ] Ícones pelo sistema (`docs/sistema-icos.md`), sem emoji de UI
- [ ] Docs atualizadas quando muda comportamento
- [ ] Deploy Pages verificado (estático) / build local (React)
