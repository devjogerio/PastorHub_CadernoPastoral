# Supabase — PastorHub

## Estrutura

- `migrations/` — migrações versionadas do banco (aplicar em ordem).
  - `0001_init.sql` — esquema inicial (tabelas, RLS, policies). Espelho de `supabase_schema.sql` na raiz.
  - `0002_ia_producao.sql` — fair-use de IA (`ia_consumo`), `profiles.plano`, marcação `gerado_ia`.
  - `0003_rag_pgvector.sql` — extensão vector, `rag_documentos`/`rag_chunks` (768d) e RPC `rag_buscar`.
- `src/supabase/functions/` — Edge Functions (Deno), fora do `tsc` do app:
  - `ai-proxy/` — proxy de IA (chaves ficam em `Deno.env`, nunca no cliente).
  - `generate-sermon/` — geração real de sermões (5 tipos × 6 tons, JSON estruturado, fair-use, telemetria).
  - `rag-ingest/` — ingestão de texto → chunks → embeddings (text-embedding-3-small, 768d).
  - `rag-search/` — busca vetorial por cosine via RPC `rag_buscar` (citações `[1] [2]`).

## Aplicar migrações

Via SQL Editor do Supabase (colar na ordem) ou CLI:

```bash
supabase link --project-ref <ref>
supabase db push
```

## Regras

- **Toda mudança de esquema entra como nova migração** (`0002_<nome>.sql`), nunca editando `0001_init.sql`.
- RLS habilitado por tabela; políticas por `user_id` (dado do pastor é privado).
- Segredos (chaves de IA/WhatsApp/pagamentos) ficam em `supabase secrets set` / `Deno.env`.
