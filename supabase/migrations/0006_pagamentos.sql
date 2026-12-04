-- =============================================================================
-- 0006 — Pagamentos reais: assinaturas, cobranças e eventos de webhook
-- Aplicar após 0005. Gateways suportados: Asaas e Mercado Pago (Pix + cartão).
-- Credenciais ficam em `supabase secrets set` — nunca no cliente.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tabela: assinaturas — uma assinatura ativa/última por pastor
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assinaturas (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    plano TEXT NOT NULL CHECK (plano IN ('offline', 'premium', 'igreja')),
    ciclo TEXT NOT NULL DEFAULT 'mensal' CHECK (ciclo IN ('mensal', 'anual')),
    valor NUMERIC(12, 2) NOT NULL CHECK (valor >= 0),
    gateway TEXT NOT NULL DEFAULT 'asaas' CHECK (gateway IN ('asaas', 'mercadopago', 'pix')),
    status TEXT NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente', 'ativa', 'atrasada', 'bloqueada', 'cancelada')),
    gateway_customer_id TEXT,
    gateway_assinatura_id TEXT,
    external_reference TEXT,
    dias_tolerancia INTEGER NOT NULL DEFAULT 7 CHECK (dias_tolerancia BETWEEN 0 AND 60),
    proxima_cobranca_em TIMESTAMPTZ,
    bloqueado_em TIMESTAMPTZ,
    regularizado_em TIMESTAMPTZ,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.assinaturas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Dono lê a própria assinatura" ON public.assinaturas;
CREATE POLICY "Dono lê a própria assinatura"
    ON public.assinaturas FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono insere a própria assinatura" ON public.assinaturas;
CREATE POLICY "Dono insere a própria assinatura"
    ON public.assinaturas FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE UNIQUE INDEX IF NOT EXISTS assinaturas_usuario_unica_idx
    ON public.assinaturas (user_id);

CREATE INDEX IF NOT EXISTS assinaturas_ciclo_idx
    ON public.assinaturas (status, proxima_cobranca_em);

CREATE INDEX IF NOT EXISTS assinaturas_gateway_assinatura_idx
    ON public.assinaturas (gateway, gateway_assinatura_id);

-- -----------------------------------------------------------------------------
-- Tabela: pagamentos_cobrancas — cobranças geradas no gateway
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pagamentos_cobrancas (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    assinatura_id UUID REFERENCES public.assinaturas(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    gateway TEXT NOT NULL CHECK (gateway IN ('asaas', 'mercadopago', 'pix')),
    gateway_cobranca_id TEXT,
    descricao TEXT,
    valor NUMERIC(12, 2) NOT NULL CHECK (valor >= 0),
    status TEXT NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente', 'paga', 'confirmada', 'atrasada', 'cancelada', 'reembolsada')),
    checkout_url TEXT,
    pix_copia_cola TEXT,
    vencimento DATE,
    pago_em TIMESTAMPTZ,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.pagamentos_cobrancas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Dono lê as próprias cobranças" ON public.pagamentos_cobrancas;
CREATE POLICY "Dono lê as próprias cobranças"
    ON public.pagamentos_cobrancas FOR SELECT USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS pagamentos_cobrancas_gateway_id_idx
    ON public.pagamentos_cobrancas (gateway, gateway_cobranca_id);

CREATE INDEX IF NOT EXISTS pagamentos_cobrancas_usuario_idx
    ON public.pagamentos_cobrancas (user_id, criado_em DESC);

-- -----------------------------------------------------------------------------
-- Tabela: pagamentos_eventos — idempotência e log de webhooks
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pagamentos_eventos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    gateway TEXT NOT NULL CHECK (gateway IN ('asaas', 'mercadopago', 'pix')),
    evento_id TEXT NOT NULL,
    tipo TEXT,
    resultado TEXT,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    processado BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (gateway, evento_id)
);

ALTER TABLE public.pagamentos_eventos ENABLE ROW LEVEL SECURITY;

-- Nenhuma policy de cliente: só service role lê/grava (webhook não tem usuário).

CREATE INDEX IF NOT EXISTS pagamentos_eventos_pendentes_idx
    ON public.pagamentos_eventos (criado_em) WHERE processado = FALSE;

-- -----------------------------------------------------------------------------
-- Agendador (opcional): ciclo de cobrança a cada hora via pg_cron + pg_net.
-- Descomente após habilitar as extensões e criar os segredos no Vault:
--   select vault.create_secret('<service-role-key>', 'service_role_key');
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
-- -----------------------------------------------------------------------------
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
-- CREATE EXTENSION IF NOT EXISTS pg_net;
-- SELECT cron.schedule('pagamentos-ciclo', '7 * * * *', $$
--   SELECT net.http_post(
--     url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
--            || '/functions/v1/pagamentos',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key')
--     ),
--     body := jsonb_build_object('acao', 'ciclo')
--   );
-- $$);
