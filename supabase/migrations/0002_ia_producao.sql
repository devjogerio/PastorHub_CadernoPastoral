-- =============================================================================
-- 0002 — IA em produção: fair-use, telemetria e guardrails de geração
-- Aplicar após 0001_init.sql (nunca editar 0001).
-- =============================================================================

-- Marcação de conteúdo gerado por IA (guardrail: revisão obrigatória do pastor)
ALTER TABLE public.sermoes
    ADD COLUMN IF NOT EXISTS gerado_ia BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.sermoes
    ADD COLUMN IF NOT EXISTS revisado_pastor BOOLEAN;

-- Plano da conta (fair-use server-authoritative da Edge generate-sermon)
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS plano TEXT NOT NULL DEFAULT 'offline';

-- -----------------------------------------------------------------------------
-- Tabela: ia_consumo — telemetria diária de gerações (tokens + custo em BRL)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ia_consumo (
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    dia DATE NOT NULL DEFAULT CURRENT_DATE,
    chamadas INTEGER NOT NULL DEFAULT 0,
    tokens_in BIGINT NOT NULL DEFAULT 0,
    tokens_out BIGINT NOT NULL DEFAULT 0,
    custo_brl NUMERIC(10, 4) NOT NULL DEFAULT 0,
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, dia)
);

ALTER TABLE public.ia_consumo ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuários veem o próprio consumo de IA"
    ON public.ia_consumo FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Usuários registram o próprio consumo de IA"
    ON public.ia_consumo FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Usuários atualizam o próprio consumo de IA"
    ON public.ia_consumo FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
