# Observabilidade e alertas (F6.3)

Estado atual do monitoramento e como plugar Sentry quando houver conta.

## O que já está implementado

| Camada | Onde | O que cobre |
| --- | --- | --- |
| Logs estruturados (Edges) | `src/supabase/functions/_shared/logs.ts` | Uma linha JSON por evento: `{ts, nivel, edge, acao, ...}` — filtrável no painel do Supabase (`Edge Functions → Logs`). Já usado em `admin-relatorios` e `beta`; padrão para as demais Edges. |
| Logs do app React | `src/lib/logger.ts` | `logger.info/warn/error` com nível e timestamp; produção silencia `debug`. |
| Custo de IA | `ia_consumo` + Edge `admin-relatorios` | Soma de chamadas e custo (BRL) em 30 dias; série diária; alerta por limite (`ALERTA_CUSTO_IA_BRL`, padrão R$ 200). |
| Alertas no painel | Admin → aba **Relatórios** | Cards de usuários/MRR/beta/custo + alertas: custo ≥ 70% do limite (atenção) e ≥ 100% (crítico), inadimplência e falhas de WhatsApp > 10/30d. |
| Webhooks de pagamento | `pagamentos_eventos` | Idempotência e log de cada evento (`resultado`); reentregas viram `duplicado`. |
| Falhas de envio WhatsApp | `whatsapp_envios` | Contagem de `falhou` por tenant; retry/backoff com 3 tentativas. |

## Como ligar Sentry (manual, quando ativar)

1. `npm i @sentry/react@9`
2. Em `src/main.tsx`:

```ts
import * as Sentry from "@sentry/react";
const dsn = import.meta.env.VITE_SENTRY_DSN;
if (dsn) Sentry.init({ dsn, environment: "producao", tracesSampleRate: 0.2 });
```

3. Secret no GitHub (`VITE_SENTRY_DSN`) e no build do APK.
4. Nas Edges, o `console.error` já aparece nos logs do Supabase; para forward
   para Sentry, use o endpoint Store (sem SDK):

```ts
await fetch("https://sentry.io/api/<projeto>/store/", {
  method: "POST",
  headers: {
    "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=<public_key>`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ message: String(e), level: "error", extra: { edge: "meet-ai" } }),
});
```

5. **Alerta de webhook falho**: agendar `pg_cron` diário que conta
   `pagamentos_eventos` com `resultado ILIKE '%erro%'` nas últimas 24h e envia
   via `net.http_post` para um webhook do Slack/WhatsApp.

## Runbook rápido

| Sintoma | Onde olhar |
| --- | --- |
| Pastores sem lembrete | `whatsapp_envios` (`status='falhou'`, `erro`) + painel WhatsApp (conexão/QR) |
| Cobrança não vira "paga" | `pagamentos_eventos` (evento chegou? resultado?) e painel do gateway |
| Custo de IA subindo | Admin → Relatórios → série de 7 dias; ajustar `ALERTA_CUSTO_IA_BRL` |
| Erro 401/403 no app | `profiles.papel` do usuário e JWT enviado às Edges |
| Relatórios admin vazios | Edge `admin-relatorios` publicada? perfil é `papel='admin'`? |
