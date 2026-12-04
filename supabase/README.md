# Supabase — PastorHub

## Estrutura

- `migrations/` — migrações versionadas do banco (aplicar em ordem).
  - `0001_init.sql` — esquema inicial (tabelas, RLS, policies). Espelho de `supabase_schema.sql` na raiz.
  - `0002_ia_producao.sql` — fair-use de IA (`ia_consumo`), `profiles.plano`, marcação `gerado_ia`.
  - `0003_rag_pgvector.sql` — extensão vector, `rag_documentos`/`rag_chunks` (768d) e RPC `rag_buscar`.
  - `0004_whatsapp_wppconnect.sql` — fila de WhatsApp (`whatsapp_envios`), opt-out e `atendimentos.telefone`/`confirmado_em`.
  - `0005_meet_ai.sql` — sessões do Meet AI (`meet_sessoes`), consentimento LGPD, retenção e RLS.
  - `0006_pagamentos.sql` — `assinaturas`, `pagamentos_cobrancas` e `pagamentos_eventos` (Asaas/Mercado Pago).
- `src/supabase/functions/` — Edge Functions (Deno), fora do `tsc` do app:
  - `ai-proxy/` — proxy de IA (chaves ficam em `Deno.env`, nunca no cliente).
  - `generate-sermon/` — geração real de sermões (5 tipos × 6 tons, JSON estruturado, fair-use, telemetria).
  - `rag-ingest/` — ingestão de texto → chunks → embeddings (text-embedding-3-small, 768d).
  - `rag-search/` — busca vetorial por cosine via RPC `rag_buscar` (citações `[1] [2]`).
  - `whatsapp/` — proxy autenticado do WPPConnect (status, QR, envio, fila, opt-out, agendador).
  - `whatsapp-webhook/` — recebe `onack`/`onmessage` do WPPConnect (token na query string; deploy com `--no-verify-jwt`).
  - `meet-ai/` — transcrição (Whisper) + relatório pastoral confidencial (fair-use, LGPD, retenção).
  - `pagamentos/` — assinaturas Asaas/Mercado Pago (checkout, cobranças, ciclo, bloqueio, relatório admin).
  - `pagamentos-webhook/` — conciliação idempotente dos webhooks (token + HMAC; deploy com `--no-verify-jwt`).

## WhatsApp

O passo a passo (Docker do WPPConnect, secrets, QR, cron e teste manual) está em
`docs/whatsapp-wppconnect.md`.

## Meet AI

O fluxo (áudio → Whisper → relatório), ações da Edge, fair-use, LGPD e teste
manual estão em `docs/meet-ai.md`.

## Pagamentos

Gateways (Asaas/Mercado Pago), secrets, webhooks, ciclo de cobrança e teste em
sandbox estão em `docs/pagamentos.md`.

## Aplicar migrações

Via SQL Editor do Supabase (colar na ordem) ou CLI:

```bash
supabase link --project-ref <ref>
supabase db push
```

## Regras

- **Toda mudança de esquema entra como nova migração** (`000N_<nome>.sql`), nunca editando `0001_init.sql`.
- RLS habilitado por tabela; políticas por `user_id` (dado do pastor é privado).
- Segredos (chaves de IA/WhatsApp/pagamentos) ficam em `supabase secrets set` / `Deno.env`.
