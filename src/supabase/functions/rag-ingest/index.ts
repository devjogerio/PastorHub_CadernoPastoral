// =============================================================================
// SUPABASE EDGE FUNCTION — rag-ingest
// -----------------------------------------------------------------------------
// Ingestão de documentos no RAG server-side: recebe o texto já extraído pelo
// cliente (.md/.txt/.pdf extraído no navegador), fatia em chunks, gera
// embeddings (text-embedding-3-small, 768 dimensões) e grava com RLS por dono.
//
// Deploy:  supabase functions deploy rag-ingest
// Secrets: supabase secrets set OPENAI_API_KEY=sk-... ALLOWED_ORIGIN=https://...
// =============================================================================
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY") || "";

function cabecalhos(req: Request): Record<string, string> {
  const permitidas = (Deno.env.get("ALLOWED_ORIGIN") || "")
    .split(",").map((o) => o.trim()).filter(Boolean);
  const origem = req.headers.get("origin") || "";
  const base: Record<string, string> = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
  if (!origem) return base;
  let ok = false;
  for (const p of permitidas) {
    try { ok = ok || new URL(origem).origin === new URL(p).origin; } catch { /* ignora */ }
  }
  if (ok) base["Access-Control-Allow-Origin"] = origem.split(",")[0].trim();
  return base;
}

function json(req: Request, corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), { status, headers: cabecalhos(req) });
}

async function autenticar(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error } = await supabase.auth.getUser();
  return error || !user ? null : { user, supabase };
}

const MAX_TEXTO = 400_000;
const TAMANHO_CHUNK = 1200;
const SOBREPOSICAO = 150;

/** Fatia o texto por parágrafos, com sobreposição, preservando seções markdown. */
export function fatiar(texto: string): { texto: string; secao: string }[] {
  const limpo = texto.replace(/\r\n/g, "\n").trim();
  const blocos = limpo.split(/\n{2,}/);
  const saida: { texto: string; secao: string }[] = [];
  let atual = "";
  let secao = "";
  for (const bloco of blocos) {
    const cabecalho = bloco.match(/^#{1,6}\s+(.+)$/m);
    if (cabecalho) secao = cabecalho[1].trim().slice(0, 120);
    const pedaco = bloco.trim();
    if (!pedaco) continue;
    if ((atual + "\n\n" + pedaco).trim().length > TAMANHO_CHUNK && atual) {
      saida.push({ texto: atual.trim(), secao });
      const rabo = atual.slice(-SOBREPOSICAO);
      atual = rabo + "\n\n" + pedaco;
    } else {
      atual = (atual ? atual + "\n\n" : "") + pedaco;
    }
  }
  if (atual.trim()) saida.push({ texto: atual.trim(), secao });
  return saida;
}

/** Embeddings em lotes de 100 textos (limite prático da API). */
async function embutir(lotes: string[]): Promise<number[][]> {
  const resp = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_API_KEY}` },
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      model: "text-embedding-3-small",
      dimensions: 768,
      input: lotes,
    }),
  });
  if (!resp.ok) {
    console.error("embeddings HTTP", resp.status, await resp.text());
    throw new Error("Falha ao vetorizar o documento.");
  }
  const dados = await resp.json();
  return (dados.data as Array<{ embedding: number[] }>).map((d) => d.embedding);
}

interface Pedido {
  documentoId?: string;
  nome: string;
  colecao?: string;
  texto: string;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cabecalhos(req) });
  try {
    const auth = await autenticar(req);
    if (!auth) return json(req, { error: "Não autorizado" }, 401);
    if (!OPENAI_API_KEY) return json(req, { error: "Vetorização não configurada no servidor." }, 503);

    const body = (await req.json().catch(() => ({}))) as Pedido;
    const nome = String(body.nome || "").trim().slice(0, 200);
    const texto = String(body.texto || "");
    if (!nome || texto.trim().length < 20) {
      return json(req, { error: "Informe o nome e um texto com pelo menos 20 caracteres." }, 400);
    }
    if (texto.length > MAX_TEXTO) {
      return json(req, { error: "Documento acima de 400 mil caracteres. Divida em arquivos menores." }, 413);
    }
    const colecao = String(body.colecao || "geral").slice(0, 60);

    const chunks = fatiar(texto);
    if (!chunks.length) return json(req, { error: "Nenhum trecho extraído do documento." }, 400);

    const embeddings: number[][] = [];
    for (let i = 0; i < chunks.length; i += 100) {
      embeddings.push(...(await embutir(chunks.slice(i, i + 100).map((c) => c.texto))));
    }

    /* reingestão: respeita o id enviado ou reutiliza o documento de mesmo nome */
    let documentoId = body.documentoId ? String(body.documentoId) : null;
    if (!documentoId) {
      const { data: existente } = await auth.supabase.from("rag_documentos")
        .select("id")
        .eq("user_id", auth.user.id).eq("nome", nome).eq("colecao", colecao)
        .maybeSingle();
      if (existente) documentoId = existente.id as string;
    }
    if (documentoId) {
      await auth.supabase.from("rag_chunks").delete().eq("documento_id", documentoId);
      const { data } = await auth.supabase.from("rag_documentos")
        .update({ nome, colecao, chunks: chunks.length, caracteres: texto.length, atualizado_em: new Date().toISOString() })
        .eq("id", documentoId).eq("user_id", auth.user.id).select("id").maybeSingle();
      if (!data) documentoId = null;
    }
    if (!documentoId) {
      const { data, error } = await auth.supabase.from("rag_documentos").insert({
        user_id: auth.user.id, nome, colecao, chunks: chunks.length, caracteres: texto.length,
      }).select("id").single();
      if (error) return json(req, { error: "Erro ao registrar o documento." }, 500);
      documentoId = data.id as string;
    }

    const linhas = chunks.map((c, i) => ({
      documento_id: documentoId,
      user_id: auth.user.id,
      idx: i,
      secao: c.secao,
      texto: c.texto,
      embedding: JSON.stringify(embeddings[i]),
    }));
    const { error: insertError } = await auth.supabase.from("rag_chunks").insert(linhas);
    if (insertError) {
      console.error("rag_chunks insert:", insertError.message);
      return json(req, { error: "Erro ao gravar os trechos vetorizados." }, 500);
    }

    return json(req, { success: true, documentoId, chunks: chunks.length, dimensoes: 768 });
  } catch (e) {
    console.error("rag-ingest erro:", e);
    return json(req, { error: "Erro interno na ingestão do documento." }, 500);
  }
});
