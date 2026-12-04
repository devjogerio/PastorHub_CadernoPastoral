-- =============================================================================
-- 0005 — Meet AI: sessões de aconselhamento (transcrição, relatório e LGPD)
-- Aplicar após 0004. A Edge `meet-ai` usa esta tabela para histórico e fair-use.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tabela: meet_sessoes — uma sessão de cuidado por linha.
-- Guarda a transcrição e o relatório gerado. `consentimento` é obrigatório:
-- sem opt-in explícito o banco recusa a linha (LGPD).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.meet_sessoes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    atendimento_id UUID REFERENCES public.atendimentos(id) ON DELETE SET NULL,
    membro_nome TEXT NOT NULL DEFAULT '',
    origem TEXT NOT NULL DEFAULT 'audio' CHECK (origem IN ('audio', 'texto')),
    consentimento BOOLEAN NOT NULL DEFAULT FALSE CHECK (consentimento),
    consentimento_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    duracao_seg INTEGER NOT NULL DEFAULT 0 CHECK (duracao_seg >= 0),
    transcricao TEXT NOT NULL DEFAULT '',
    resumo TEXT NOT NULL DEFAULT '',
    sentimento TEXT NOT NULL DEFAULT 'Indefinido',
    score INTEGER NOT NULL DEFAULT 50 CHECK (score BETWEEN 0 AND 100),
    risco TEXT NOT NULL DEFAULT 'baixo'
        CHECK (risco IN ('baixo', 'medio', 'alto', 'critico')),
    relatorio JSONB NOT NULL DEFAULT '{}'::jsonb,
    modelo_asr TEXT,
    modelo_analise TEXT,
    tokens_in BIGINT NOT NULL DEFAULT 0,
    tokens_out BIGINT NOT NULL DEFAULT 0,
    custo_brl NUMERIC(12, 4) NOT NULL DEFAULT 0,
    retencao_dias INTEGER NOT NULL DEFAULT 90 CHECK (retencao_dias BETWEEN 1 AND 3650),
    expira_em TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '90 days'),
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.meet_sessoes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Dono lê suas sessões do Meet AI" ON public.meet_sessoes;
CREATE POLICY "Dono lê suas sessões do Meet AI"
    ON public.meet_sessoes FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono insere suas sessões do Meet AI" ON public.meet_sessoes;
CREATE POLICY "Dono insere suas sessões do Meet AI"
    ON public.meet_sessoes FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono atualiza suas sessões do Meet AI" ON public.meet_sessoes;
CREATE POLICY "Dono atualiza suas sessões do Meet AI"
    ON public.meet_sessoes FOR UPDATE USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono exclui suas sessões do Meet AI" ON public.meet_sessoes;
CREATE POLICY "Dono exclui suas sessões do Meet AI"
    ON public.meet_sessoes FOR DELETE USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS meet_sessoes_usuario_idx
    ON public.meet_sessoes (user_id, criado_em DESC);

CREATE INDEX IF NOT EXISTS meet_sessoes_expira_idx
    ON public.meet_sessoes (expira_em);

CREATE INDEX IF NOT EXISTS meet_sessoes_risco_idx
    ON public.meet_sessoes (user_id, risco)
    WHERE risco IN ('alto', 'critico');

-- -----------------------------------------------------------------------------
-- Retenção automática (opcional): apaga sessões vencidas todo dia às 03:10.
-- Descomente após habilitar pg_cron. A Edge também ignora linhas expiradas.
-- -----------------------------------------------------------------------------
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
-- SELECT cron.schedule('meet-retencao', '10 3 * * *', $$
--   DELETE FROM public.meet_sessoes WHERE expira_em < NOW();
-- $$);
