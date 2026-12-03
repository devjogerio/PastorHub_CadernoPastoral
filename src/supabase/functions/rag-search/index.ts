// =============================================================================
// SUPABASE EDGE FUNCTION — rag-search
// -----------------------------------------------------------------------------
// Busca vetorial sobre rag_chunks (cosine via RPC rag_buscar), restrita ao
// usuário autenticado. O cliente combina com BM25 local (busca híbrida) e
// numerou as fontes como [1] [2] nas citações da resposta.
//
// Deploy:  supabase functions deploy rag-search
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

async function embutirConsulta(pergunta: string): Promise<number[]> {
  const resp = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_API_KEY}` },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({ model: "text-embedding-3-small", dimensions: 768, input: pergunta }),
  });
  if (!resp.ok) throw new Error("Falha ao vetorizar a pergunta.");
  const dados = await resp.json();
  return dados.data?.[0]?.embedding as number[];
}

interface Pedido {
  pergunta: string;
  colecoes?: string[];
  k?: number;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cabecalhos(req) });
  try {
    const auth = await autenticar(req);
    if (!auth) return json(req, { error: "Não autorizado" }, 401);
    if (!OPENAI_API_KEY) return json(req, { error: "Busca vetorial não configurada no servidor." }, 503);

    const body = (await req.json().catch(() => ({}))) as Pedido;
    const pergunta = String(body.pergunta || "").trim().slice(0, 1000);
    if (!pergunta) return json(req, { error: "Informe a pergunta." }, 400);

    const k = Math.min(Math.max(Number(body.k) || 4, 1), 12);
    const colecoes = Array.isArray(body.colecoes)
      ? body.colecoes.slice(0, 20).map((c) => String(c).slice(0, 60))
      : null;

    const embedding = await embutirConsulta(pergunta);
    const { data, error } = await auth.supabase.rpc("rag_buscar", {
      consulta: embedding,
      colecoes,
      limite: k,
    });
    if (error) {
      console.error("rag_buscar:", error.message);
      return json(req, { error: "Erro na busca vetorial (migração 0003 aplicada?)." }, 500);
    }

    const fontes = (data || []).map((r: {
      documento_id: string; nome: string; colecao: string; secao: string;
      texto: string; similaridade: number;
    }, i: number) => ({
      n: i + 1,
      doc: r.nome,
      colecao: r.colecao,
      secao: r.secao,
      texto: r.texto,
      score: Number(Number(r.similaridade).toFixed(4)),
      documentoId: r.documento_id,
    }));

    return json(req, { ok: true, fontes, modo: fontes.length ? "vetorial" : "sem-contexto" });
  } catch (e) {
    console.error("rag-search erro:", e);
    return json(req, { error: "Erro interno na busca." }, 500);
  }
});
