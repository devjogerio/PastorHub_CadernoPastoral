# Supabase — PastorHub

## Estrutura

- `migrations/` — migrações versionadas do banco (aplicar em ordem).
  - `0001_init.sql` — esquema inicial (tabelas, RLS, policies). Espelho de `supabase_schema.sql` na raiz.
- `functions/` — Edge Functions (Deno):
  - `ai-proxy/` — proxy de IA (chaves ficam em `Deno.env`, nunca no cliente).
  - `generate-sermon/` — geração real de sermões (implementação pendente; ver `index.ts.example`).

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
