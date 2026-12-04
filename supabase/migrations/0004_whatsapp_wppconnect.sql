-- =============================================================================
-- 0004 — WhatsApp via WPPConnect (fila de envios, opt-out e confirmação)
-- Aplicar após 0003. O servidor WPPConnect é self-hosted (Node + Chrome).
-- =============================================================================

-- Telefone do membro (usado para lembretes e confirmação por resposta)
ALTER TABLE public.atendimentos
    ADD COLUMN IF NOT EXISTS telefone TEXT;

ALTER TABLE public.atendimentos
    ADD COLUMN IF NOT EXISTS confirmado_em TIMESTAMPTZ;

-- -----------------------------------------------------------------------------
-- Tabela: whatsapp_envios — fila idempotente com retry/backoff
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_envios (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    atendimento_id UUID REFERENCES public.atendimentos(id) ON DELETE SET NULL,
    telefone TEXT NOT NULL,
    mensagem TEXT NOT NULL,
    template TEXT,
    status TEXT NOT NULL DEFAULT 'fila'
        CHECK (status IN ('fila', 'enviando', 'enviado', 'entregue', 'lido', 'falhou', 'cancelado')),
    tentativas INTEGER NOT NULL DEFAULT 0,
    proxima_tentativa TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    erro TEXT,
    wpp_message_id TEXT,
    ack INTEGER,
    idempotency_key TEXT UNIQUE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    enviado_em TIMESTAMPTZ,
    entregue_em TIMESTAMPTZ,
    lido_em TIMESTAMPTZ
);

ALTER TABLE public.whatsapp_envios ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Dono lê seus envios de WhatsApp" ON public.whatsapp_envios;
CREATE POLICY "Dono lê seus envios de WhatsApp"
    ON public.whatsapp_envios FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono insere seus envios de WhatsApp" ON public.whatsapp_envios;
CREATE POLICY "Dono insere seus envios de WhatsApp"
    ON public.whatsapp_envios FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono atualiza seus envios de WhatsApp" ON public.whatsapp_envios;
CREATE POLICY "Dono atualiza seus envios de WhatsApp"
    ON public.whatsapp_envios FOR UPDATE USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS whatsapp_envios_fila_idx
    ON public.whatsapp_envios (status, proxima_tentativa);

CREATE INDEX IF NOT EXISTS whatsapp_envios_mensagem_idx
    ON public.whatsapp_envios (wpp_message_id);

CREATE INDEX IF NOT EXISTS whatsapp_envios_usuario_idx
    ON public.whatsapp_envios (user_id, criado_em DESC);

CREATE INDEX IF NOT EXISTS atendimentos_telefone_idx
    ON public.atendimentos (telefone) WHERE telefone IS NOT NULL;

-- -----------------------------------------------------------------------------
-- Tabela: whatsapp_optout — quem pediu para não receber mensagens
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_optout (
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    telefone TEXT NOT NULL,
    motivo TEXT,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, telefone)
);

ALTER TABLE public.whatsapp_optout ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Dono lê o próprio opt-out" ON public.whatsapp_optout;
CREATE POLICY "Dono lê o próprio opt-out"
    ON public.whatsapp_optout FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono insere o próprio opt-out" ON public.whatsapp_optout;
CREATE POLICY "Dono insere o próprio opt-out"
    ON public.whatsapp_optout FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono remove o próprio opt-out" ON public.whatsapp_optout;
CREATE POLICY "Dono remove o próprio opt-out"
    ON public.whatsapp_optout FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- Agendador (opcional): processa a fila a cada minuto via pg_cron + pg_net.
-- Descomente após habilitar as extensões e configurar os secrets no Vault:
--   select vault.create_secret('<service-role-key>', 'service_role_key');
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
-- -----------------------------------------------------------------------------
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
-- CREATE EXTENSION IF NOT EXISTS pg_net;
-- SELECT cron.schedule('whatsapp-fila', '* * * * *', $$
--   SELECT net.http_post(
--     url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
--            || '/functions/v1/whatsapp',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key')
--     ),
--     body := jsonb_build_object('acao', 'processar')
--   );
-- $$);
