# WhatsApp no PastorHub (WPPConnect self-hosted)

> Status: **código pronto** (F2). A validação end-to-end depende de uma instância
> WPPConnect rodando e de um número de WhatsApp pareado — ação manual.
>
> Esta integração usa o **WPPConnect Server** (API REST sobre WhatsApp Web), e
> não a Meta Cloud API oficial. É mais rápida de colocar no ar, mas o número
> fica sujeito às políticas do WhatsApp Web e a bloqueios. Para produção em
> escala, migrar para a Cloud API oficial deve ser reavaliado.

## Arquitetura

```
Painel / app React
      │  JWT do Supabase (nunca vê o secret do WPPConnect)
      ▼
Edge Function `whatsapp`  ─────►  WPPConnect Server (Docker/Node + Chromium)
      │   fila/idempotência             │  sessão WhatsApp pareada por QR
      ▼                                  ▼
Postgres (whatsapp_envios,        WhatsApp do membro
whatsapp_optout, atendimentos)          │
      ▲                                  │ onack / onmessage
      │                                  ▼
Edge Function `whatsapp-webhook` ◄── webhook autenticado por token
```

- O navegador só fala com a Edge Function `whatsapp`.
- A Edge gera o token da sessão via `generate-token` e chama `/api/<sessão>/*`.
- O WPPConnect chama a Edge `whatsapp-webhook` quando a mensagem é entregue,
  lida ou respondida.
- A fila fica em `whatsapp_envios` (status, tentativas, retry, `idempotency_key`).
- `whatsapp_optout` bloqueia e cancela envios para quem pediu para sair.

## 1. Subir o WPPConnect Server

Use Docker com volume persistente para não perder a sessão pareada:

```yaml
# docker-compose.yml (na máquina/servidor do WhatsApp, não no Supabase)
services:
  wppconnect:
    image: wppconnect/wppconnect-server:${WPP_SERVER_TAG:-latest}
    container_name: wpp-server
    restart: unless-stopped
    ports:
      - "21465:21465"
    env_file: .env
    volumes:
      - wppconnect_tokens:/usr/src/wpp-server/tokens
      - wppconnect_user_data:/usr/src/wpp-server/userDataDir
      - wppconnect_logs:/usr/src/wpp-server/log
    healthcheck:
      test: ["CMD-SHELL", "wget -q --spider http://127.0.0.1:21465/healthz || exit 1"]
      interval: 30s
      timeout: 10s
      retries: 5
      start_period: 30s
volumes:
  wppconnect_tokens: {}
  wppconnect_user_data: {}
  wppconnect_logs: {}
```

`.env` mínimo (copie de `.env.example` do projeto WPPConnect):

```dotenv
SECRET_KEY=<segredo-longo-e-aleatorio>     # vira o WPPCONNECT_SECRET da Edge
PORT=21465
WEBHOOK_URL=https://<ref>.supabase.co/functions/v1/whatsapp-webhook?token=<WPP_WEBHOOK_SECRET>
WEBHOOK_ALLOWED_URLS=https://<ref>.supabase.co/functions/v1/whatsapp-webhook?token=<WPP_WEBHOOK_SECRET>
WPP_SERVER_TAG=latest                       # em produção, fixe uma versão X.Y.Z
```

> `WEBHOOK_ALLOWED_URLS` precisa conter a URL **exata** do webhook. O WPPConnect
> recusa destinos fora dessa allowlist. Mantenha o token na query string e trate
> a URL como credencial (não logue em proxies).

Confira: `curl -fsS http://localhost:21465/healthz`.

## 2. Secrets e deploy das Edge Functions

```bash
supabase secrets set \
  WPPCONNECT_URL=https://wpp.suaigreja.com \
  WPPCONNECT_SECRET=<SECRET_KEY do .env> \
  WPPCONNECT_SESSION=pastorhub \
  WPP_WEBHOOK_SECRET=<aleatorio> \
  ALLOWED_ORIGIN=https://devjogerio.github.io,http://localhost:5173

supabase functions deploy whatsapp
supabase functions deploy whatsapp-webhook --no-verify-jwt
```

`--no-verify-jwt` é obrigatório no webhook: quem chama é o WPPConnect, sem JWT
do Supabase. A autenticação é feita pelo `?token=` comparado em tempo constante
com `WPP_WEBHOOK_SECRET`; sem esse secret o endpoint responde 401.

## 3. Banco

Aplique a migração `0004_whatsapp_wppconnect.sql` junto com as anteriores:

```bash
supabase db push
```

Ela cria `whatsapp_envios`, `whatsapp_optout`, adiciona `atendimentos.telefone`
e `atendimentos.confirmado_em`, com RLS por `user_id`.

## 4. Parear o número

1. Abra o painel → **WhatsApp** → **Conectar / gerar QR**.
2. No celular da igreja: WhatsApp → **Aparelhos conectados** → **Conectar aparelho**.
3. Leia o QR. O status muda para **Conectado**.
4. Envie uma mensagem de teste pelo formulário do painel.

O QR expira em poucos minutos; gere outro se necessário. A sessão fica no volume
do container e sobrevive a reinícios.

## 5. Agendador (lembretes do dia)

A Edge expõe `acao: "agendar-hoje"` (usuário logado agenda os próprios
atendimentos; o service role agenda todos) e `acao: "processar"` (exclusiva do
service role) para drenar a fila.

Opção A — `pg_cron` + `pg_net` (SQL Editor, após habilitar as extensões):

```sql
select vault.create_secret('<service-role-key>', 'service_role_key');
select vault.create_secret('https://<ref>.supabase.co', 'project_url');

select cron.schedule('whatsapp-lembretes', '0 11 * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/whatsapp',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
    ),
    body := jsonb_build_object('acao', 'agendar-hoje')
  );
$$);

select cron.schedule('whatsapp-fila', '*/5 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/whatsapp',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
    ),
    body := jsonb_build_object('acao', 'processar')
  );
$$);
```

`11:00 UTC` = `08:00` em São Paulo. A janela do dia é calculada em
`America/Sao_Paulo` e a chave de idempotência (`<atendimento>:lembrete:<dia>`)
impede lembrete duplicado no mesmo dia.

## 6. Confirmação e opt-out

O webhook trata:

| Evento | Efeito |
| --- | --- |
| `onack` 1/2/3 | `enviado` → `entregue` → `lido` (nunca regride) |
| `onmessage` com `1`, `sim`, `confirmo` | grava `atendimentos.confirmado_em` |
| `onmessage` com `sair`, `parar`, `cancelar` | grava `whatsapp_optout` e cancela a fila do telefone |
| grupo / `fromMe` | ignorado |

A confirmação aparece no painel (**Confirmadas**) e pode ser lida no app via
`atendimentos.confirmado_em`. Respostas livres não são interpretadas.

## 7. Teste manual (sem depender do painel)

```bash
# 1) token de sessão
TOKEN=$(curl -s -X POST http://localhost:21465/api/pastorhub/<SECRET_KEY>/generate-token | jq -r '.token')

# 2) status
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:21465/api/pastorhub/status-session

# 3) envio (phone é uma LISTA na versão atual do servidor)
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"phone":["5511999999999"],"message":"Teste PastorHub"}' \
  http://localhost:21465/api/pastorhub/send-message

# 4) simular webhook de leitura
curl -s -X POST "https://<ref>.supabase.co/functions/v1/whatsapp-webhook?token=<WPP_WEBHOOK_SECRET>" \
  -H 'Content-Type: application/json' \
  -d '{"event":"onack","session":"pastorhub","id":"<id-da-mensagem>","ack":3}'
```

## 8. Segurança e LGPD

- `WPPCONNECT_SECRET`, `WPP_WEBHOOK_SECRET` e `SUPABASE_SERVICE_ROLE_KEY` só em
  `supabase secrets`/`.env` do servidor — nunca no repositório ou no navegador.
- O painel exige `profiles.papel = 'admin'` para conectar/desconectar a sessão.
- Cada pastor só lê e envia pelos próprios registros (RLS em `whatsapp_envios` e
  `whatsapp_optout`).
- Opt-out é levado a sério: a fila cancela envios e o painel permite remover o
  bloqueio apenas de forma explícita.
- A sessão pareada dá acesso ao WhatsApp da igreja. Restrinja a rede do servidor,
  use HTTPS e faça backup do volume com cuidado.
