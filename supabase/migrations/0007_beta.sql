-- =============================================================================
-- 0007 — Beta fechado: lista de espera do site (go-to-market, F6.1)
-- Aplicar após 0006. Inserção só pela Edge `beta` (service role) — sem policy
-- de INSERT para clientes, evitando spam direto no banco.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.beta_inscricoes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nome TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE
        CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'),
    igreja TEXT,
    cidade TEXT,
    origem TEXT NOT NULL DEFAULT 'site',
    status TEXT NOT NULL DEFAULT 'lista'
        CHECK (status IN ('lista', 'convidado', 'beta', 'cliente', 'recusado')),
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.beta_inscricoes ENABLE ROW LEVEL SECURITY;

-- Nenhuma policy de INSERT/UPDATE/DELETE: só o service role (Edges) escreve.
-- Admin acompanha a lista pelo painel.

DROP POLICY IF EXISTS "Admin lê inscrições do beta" ON public.beta_inscricoes;
CREATE POLICY "Admin lê inscrições do beta"
    ON public.beta_inscricoes FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.papel = 'admin'
        )
    );

CREATE INDEX IF NOT EXISTS beta_inscricoes_status_idx
    ON public.beta_inscricoes (status, criado_em DESC);
