-- =============================================================================
-- 0003 — RAG real com pgvector (busca vetorial + citações)
-- Requer a extensão pgvector habilitada no projeto Supabase.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS vector;

-- -----------------------------------------------------------------------------
-- Tabela: rag_documentos — índice de documentos enviados pelo pastor
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rag_documentos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    nome TEXT NOT NULL,
    colecao TEXT NOT NULL DEFAULT 'geral',
    caracteres INTEGER NOT NULL DEFAULT 0,
    chunks INTEGER NOT NULL DEFAULT 0,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.rag_documentos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Dono lê seus documentos RAG" ON public.rag_documentos;
CREATE POLICY "Dono lê seus documentos RAG"
    ON public.rag_documentos FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono insere seus documentos RAG" ON public.rag_documentos;
CREATE POLICY "Dono insere seus documentos RAG"
    ON public.rag_documentos FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono atualiza seus documentos RAG" ON public.rag_documentos;
CREATE POLICY "Dono atualiza seus documentos RAG"
    ON public.rag_documentos FOR UPDATE USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono remove seus documentos RAG" ON public.rag_documentos;
CREATE POLICY "Dono remove seus documentos RAG"
    ON public.rag_documentos FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- Tabela: rag_chunks — trechos vetorizados (768 dimensões, text-embedding-3-small)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rag_chunks (
    id BIGSERIAL PRIMARY KEY,
    documento_id UUID REFERENCES public.rag_documentos(id) ON DELETE CASCADE NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    idx INTEGER NOT NULL,
    secao TEXT DEFAULT '',
    texto TEXT NOT NULL,
    embedding VECTOR(768),
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.rag_chunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Dono lê seus chunks RAG" ON public.rag_chunks;
CREATE POLICY "Dono lê seus chunks RAG"
    ON public.rag_chunks FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono insere seus chunks RAG" ON public.rag_chunks;
CREATE POLICY "Dono insere seus chunks RAG"
    ON public.rag_chunks FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono remove seus chunks RAG" ON public.rag_chunks;
CREATE POLICY "Dono remove seus chunks RAG"
    ON public.rag_chunks FOR DELETE USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS rag_chunks_embedding_idx
    ON public.rag_chunks USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS rag_chunks_documento_idx
    ON public.rag_chunks (documento_id);

-- -----------------------------------------------------------------------------
-- Função: rag_buscar — busca vetorial por cosine, restrita ao dono
-- Usada pela Edge Function rag-search (busca híbrida: vetorial aqui + BM25 no cliente)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rag_buscar(
    consulta VECTOR(768),
    colecoes TEXT[] DEFAULT NULL,
    limite INTEGER DEFAULT 4
)
RETURNS TABLE (
    documento_id UUID,
    nome TEXT,
    colecao TEXT,
    secao TEXT,
    texto TEXT,
    similaridade DOUBLE PRECISION
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
    SELECT c.documento_id, d.nome, d.colecao, c.secao, c.texto,
           1 - (c.embedding <=> consulta) AS similaridade
    FROM public.rag_chunks c
    JOIN public.rag_documentos d ON d.id = c.documento_id
    WHERE c.user_id = auth.uid()
      AND c.embedding IS NOT NULL
      AND (colecoes IS NULL OR array_length(colecoes, 1) IS NULL OR d.colecao = ANY(colecoes))
    ORDER BY c.embedding <=> consulta
    LIMIT LEAST(GREATEST(limite, 1), 12);
$$;

REVOKE ALL ON FUNCTION public.rag_buscar(VECTOR, TEXT[], INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rag_buscar(VECTOR, TEXT[], INTEGER) TO authenticated;
