# Pagamentos reais — Asaas e Mercado Pago

F4 do roadmap. Assinaturas Pix + cartão (BRL) com dois gateways suportados
pela mesma Edge `pagamentos`; escolha no checkout, conciliação automática por
webhook e bloqueio por inadimplência.

## Arquitetura

| Camada | Arquivo |
| --- | --- |
| Migração | `supabase/migrations/0006_pagamentos.sql` |
| Edge principal | `src/supabase/functions/pagamentos/index.ts` |
| Edge webhook | `src/supabase/functions/pagamentos-webhook/index.ts` |
| Domínio puro | `src/supabase/functions/_shared/pagamentos.ts` (+ testes) |
| Cliente React | `src/lib/supabase/pagamentos.ts` |
| Checkout | `src/features/planos/PlanosPage.tsx` (rota `#/planos`) |
| Resumo admin | `src/features/admin/AdminPage.tsx` → aba Financeiro |

Fluxo:

1. O pastor escolhe plano, ciclo, **gateway** (Asaas ou Mercado Pago) e forma
   de pagamento (Pix à vista ou cartão recorrente).
2. A Edge cria a assinatura (`assinaturas`) e a primeira cobrança
   (`pagamentos_cobrancas`), devolvendo **checkout URL**, **Pix copia e cola**
   ou **QR (base64)**.
3. O gateway confirma o pagamento e chama o webhook → cobrança vira `paga` e a
   assinatura `ativa`, com a próxima cobrança agendada.
4. O cron (ação `ciclo`) gera as cobranças seguintes na data e aplica
   **bloqueio** após a tolerância (7 dias) — server-authoritative.

## Ações da Edge `pagamentos`

| `acao` | Acesso | Descrição |
| --- | --- | --- |
| `status` | usuário | gateways disponíveis, assinatura, cobranças, tabela de preços |
| `assinar` | usuário | cria assinatura + primeira cobrança no gateway |
| `cobrancas` | usuário | histórico de cobranças |
| `cancelar` | usuário | cancela local (e `preapproval` no MP quando existe) |
| `relatorio` | admin | total, MRR real, inadimplentes, por status |
| `ciclo` | agendador (service role) | recorrência + bloqueio |

Preços autoritativos no servidor (`TABELA_PRECOS`): Premium R$ 49,90/mês ou
R$ 598,80/ano · Igreja R$ 149,90/mês ou R$ 1.499/ano.

## Gateways

### Asaas (recomendado para Pix)
- API v3, **sandbox próprio** — ideal para validar sem dinheiro real.
- Cria `customer` (exige **CPF/CNPJ**, o app pede no checkout) e `payment`
  com `billingType` PIX/BOLETO/CREDIT_CARD; `invoiceUrl` vira o checkout.
- A recorrência é cobrança a cobrança (a Edge gera a próxima no `ciclo`).
- Webhook envia o payload completo (`event`, `payment.id`, `payment.status`).

### Mercado Pago
- **Cartão recorrente**: `POST /preapproval` → `init_point` (página de checkout
  do MP; a recorrência fica no gateway).
- **Pix à vista**: `POST /v1/payments` (`payment_method_id: pix`) → `qr_code`,
  `qr_code_base64` e `ticket_url`.
- Webhook chega só com o id (`action`/`data.id`); a Edge busca o detalhe em
  `/v1/payments/{id}` ou `/preapproval/{id}` e valida o HMAC do `x-signature`.

## Secrets (manual)

```bash
supabase db push                                  # aplica 0001 → 0006
supabase secrets set \
  ASAAS_API_KEY=... \
  ASAAS_API_KEY_SANDBOX=... \
  ASAAS_ENV=sandbox \
  MERCADOPAGO_ACCESS_TOKEN=... \
  PAG_WEBHOOK_SECRET=$(openssl rand -hex 24) \
  ALLOWED_ORIGIN=https://devjogerio.github.io
supabase functions deploy pagamentos
supabase functions deploy pagamentos-webhook --no-verify-jwt
```

URLs de webhook nos painéis dos gateways (troque `<ref>` e o segredo):

```
https://<ref>.supabase.co/functions/v1/pagamentos-webhook?token=<PAG_WEBHOOK_SECRET>
```

- **Asaas**: em Webhooks, configure a mesma URL e o *verification token*
  (enviado no header `asaas-access-token` — a Edge valida).
- **Mercado Pago**: em Webhooks, event `payment` e `preapproval` com a URL
  acima; copie a *chave secreta* para `MERCADOPAGO_WEBHOOK_SECRET`.

> **Sandbox:** Asaas funciona em sandbox isolado (`ASAAS_ENV=sandbox`).
> O Mercado Pago não tem sandbox aberto para `preapproval`; valide com
> usuários de teste do MP ou valores reais baixos em produção.

## Cron (opcional)

Descomente o bloco no fim de `0006_pagamentos.sql` para rodar o `ciclo` a cada
hora (pg_cron + pg_net, mesmos segredos do Vault usados no WhatsApp).

## Teste manual

1. `status` deve listar os gateways configurados e a tabela de preços.
2. Assine Premium via **Asaas sandbox** (Pix) com um CPF de teste → copie o
   código Pix/abra o checkout.
3. No painel do Asaas, marque a cobrança como recebida → webhook deve mudar a
   cobrança para `paga` e a assinatura para `ativa`.
4. Simule atraso: rode `ciclo` com `proxima_cobranca_em` no passado → nova
   cobrança criada; com atraso > tolerância → `bloqueada`.
5. Repita com **Mercado Pago** (Pix e cartão/preapproval).
6. `cancelar` deve cancelar local (e o preapproval no MP).
7. Reenvie um webhook já processado → `duplicado: true` sem duplicar efeito.

## Demo estático (sem backend)

A página **`planos.html`** (estático) mostra os 3 planos com o ciclo
mensal/anual e gera **Pix copia e cola real** (BR Code/EMV, `js/pagamentos.js`)
com chave de demonstração — nenhum valor é cobrado. O checkout com Asaas/
Mercado Pago é executado no app (PWA/APK) pela Edge `pagamentos`.

## Estados

- Cobrança: `pendente → paga | confirmada | atrasada | cancelada | reembolsada`
  (normalização dos status do Asaas/MP em `_shared/pagamentos.ts`).
- Assinatura: `pendente → ativa | atrasada | bloqueada | cancelada`.
- Bloqueio: atraso **>** `dias_tolerancia` (padrão 7). Regularização acontece
  pelo webhook de pagamento (status volta a `ativa`).
