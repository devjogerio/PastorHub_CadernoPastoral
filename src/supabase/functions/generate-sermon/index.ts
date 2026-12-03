// =============================================================================
// SUPABASE EDGE FUNCTION — generate-sermon
// -----------------------------------------------------------------------------
// Geração real de esboços de sermão (5 tipos × 6 tons) com:
//   · autenticação Supabase Auth (JWT) em toda chamada;
//   · fair-use por plano (limite diário em `ia_consumo`, lido de profiles.plano);
//   · saída JSON estruturado (response_format json_object);
//   · telemetria de tokens + custo estimado em BRL (gpt-4o-mini);
//   · guardrails: política de conteúdo no prompt e `requer_revisao: true`.
//
// Deploy:  supabase functions deploy generate-sermon
// Secrets: supabase secrets set OPENAI_API_KEY=sk-... ALLOWED_ORIGIN=https://...
// Local:   supabase functions serve
// =============================================================================
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

/* --------------------------------------------------------------- CORS ---- */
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

/* ------------------------------------------------------------ domínio ---- */
interface Pedido {
  titulo?: string;
  texto_biblico: string;
  tema: string;
  publico_alvo: string;
  tipo_sermao: string;
  tom?: string;
  observacoes?: string;
}

const TIPOS = ["Expositivo", "Temático", "Textual", "Narrativo", "Evangelístico"];
const TONS = ["Encorajador", "Desafiador", "Consolador", "Evangelístico", "Profético", "Pastoral"];

const GUIA_TIPO: Record<string, string> = {
  Expositivo: "exponha o texto versículo a versículo, respeitando o contexto histórico e literário",
  Temático: "organize o texto em torno de um tema bíblico transversal com apoio em várias passagens",
  Textual: "desenvolva os pontos a partir de palavras-chave do próprio texto",
  Narrativo: "siga a narrativa bíblica e destaque as lições de fé no percurso dos personagens",
  Evangelístico: "clareie o evangelho e conduza ao chamado à fé sem pressão",
};

const GUIA_TOM: Record<string, string> = {
  Encorajador: "tom de esperança e estímulo prático",
  Desafiador: "tom firme de convite à obediência e ao arrependimento",
  Consolador: "tom acolhedor para momentos de dor e perda",
  Evangelístico: "tom claro e acessível para quem ainda não conhece Jesus",
  Profético: "tom de exortação corajosa, sem sensacionalismo",
  Pastoral: "tom de cuidado próximo e acompanhamento de vidas",
};

/* Fair-use: limite diário de gerações por plano (server-authoritative) */
const LIMITES_PLANO: Record<string, number> = { offline: 3, premium: 30, igreja: 60 };
const LIMITE_PADRAO = 3;

/* Precificação gpt-4o-mini (USD por 1M tokens) e câmbio usado na telemetria */
const PRECO_IN_USD = 0.15 / 1_000_000;
const PRECO_OUT_USD = 0.6 / 1_000_000;
const CAMBIO_BRL = 5.5;

const SISTEMA = `Você é um assistente teológico experiente, especializado em hermenêutica bíblica e homilética.
Escreva esboços de sermão fiéis à Escritura, com linguagem pastoral acessível e profundidade teológica.
POLÍTICA DE CONTEÚDO: sem discurso de ódio, sem promessa de cura garantida, sem pedidos de dinheiro,
sem interpretações apocalípticas datais; cite referências bíblicas reais e sinalize quando um ponto
for aplicação e não doutrina. Todo conteúdo exige revisão do pastor antes de ser pregado ou publicado.
Responda APENAS com JSON no formato: {"titulo": string, "resumo": string, "conteudo_html": string, "tags": string[]}`;

function montarPrompt(p: Pedido): string {
  const tipo = TIPOS.includes(p.tipo_sermao) ? p.tipo_sermao : "Expositivo";
  const tom = p.tom && TONS.includes(p.tom) ? p.tom : "Pastoral";
  return `Crie um esboço completo de sermão ${tipo} com tom ${tom}.
Texto bíblico: ${p.texto_biblico}
Tema: ${p.tema}
Público-alvo: ${p.publico_alvo}
Orientação de tipo: ${GUIA_TIPO[tipo]}.
Orientação de tom: ${GUIA_TOM[tom]}.
${p.observacoes ? `Observações do pastor: ${p.observacoes}` : ""}

Estrutura obrigatória em conteudo_html (HTML simples: h2, h3, p, strong, em, ul, li):
título (h2), introdução contextualizada, desenvolvimento com 3 pontos (h3, com exposição do texto,
mínimo 2 referências cruzadas, aplicação prática e ilustração), conclusão com apelo e oração final,
e 5 a 7 referências bíblicas adicionais para estudo.
"titulo" deve repetir o título do h2. "tags" deve ter 3 a 5 palavras-chave em minúsculas.`;
}

/* ------------------------------------------------------------ auth ------- */
async function autenticar(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error } = await supabase.auth.getUser();
  return error || !user ? null : { user, supabase };
}

/* -------------------------------------------------- fair-use + telemetria */
async function consumoDoDia(
  supabase: ReturnType<typeof createClient>,
  userId: string,
): Promise<{ chamadas: number; plano: string }> {
  const hoje = new Date().toISOString().slice(0, 10);
  const [{ data: perfil }, { data: linhas }] = await Promise.all([
    supabase.from("profiles").select("plano").eq("id", userId).maybeSingle(),
    supabase.from("ia_consumo")
      .select("chamadas")
      .eq("user_id", userId)
      .eq("dia", hoje)
      .maybeSingle(),
  ]);
  const plano = String((perfil as { plano?: string } | null)?.plano || "offline");
  return { chamadas: Number(linhas?.chamadas || 0), plano };
}

async function registrarConsumo(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  tokensIn: number,
  tokensOut: number,
  custoBRL: number,
): Promise<void> {
  const hoje = new Date().toISOString().slice(0, 10);
  const { data: atual } = await supabase.from("ia_consumo")
    .select("chamadas, tokens_in, tokens_out, custo_brl")
    .eq("user_id", userId).eq("dia", hoje).maybeSingle();
  const linha = {
    user_id: userId,
    dia: hoje,
    chamadas: Number(atual?.chamadas || 0) + 1,
    tokens_in: Number(atual?.tokens_in || 0) + tokensIn,
    tokens_out: Number(atual?.tokens_out || 0) + tokensOut,
    custo_brl: Number(atual?.custo_brl || 0) + custoBRL,
  };
  const { error } = await supabase.from("ia_consumo").upsert(linha, {
    onConflict: "user_id,dia",
  });
  if (error) console.error("telemetria ia_consumo:", error.message);
}

/* ------------------------------------------------------------ rota ------- */
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cabecalhos(req) });

  try {
    const auth = await autenticar(req);
    if (!auth) return json(req, { error: "Não autorizado" }, 401);
    if (!OPENAI_API_KEY) {
      return json(req, { error: "Geração por IA não configurada no servidor." }, 503);
    }

    const body = (await req.json().catch(() => ({}))) as Pedido;
    const obrigatorios = ["texto_biblico", "tema", "publico_alvo", "tipo_sermao"];
    if (!obrigatorios.every((c) => String(body[c] || "").trim())) {
      return json(req, { error: "Campos obrigatórios faltando", required: obrigatorios }, 400);
    }

    const pedido: Pedido = {
      titulo: String(body.titulo || "").slice(0, 200) || undefined,
      texto_biblico: String(body.texto_biblico).slice(0, 300),
      tema: String(body.tema).slice(0, 120),
      publico_alvo: String(body.publico_alvo).slice(0, 120),
      tipo_sermao: String(body.tipo_sermao).slice(0, 60),
      tom: body.tom ? String(body.tom).slice(0, 40) : undefined,
      observacoes: body.observacoes ? String(body.observacoes).slice(0, 2000) : undefined,
    };

    /* fair-use por plano (server-authoritative) */
    const { chamadas, plano } = await consumoDoDia(auth.supabase, auth.user.id);
    const limite = LIMITES_PLANO[plano] ?? LIMITE_PADRAO;
    if (chamadas >= limite) {
      return json(req, {
        error: `Limite diário de gerações atingido para o plano ${plano} (${limite}/dia).`,
        limite: { usado: chamadas, max: limite, plano },
      }, 429);
    }

    /* chamada ao provedor (timeout de 60s) */
    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_API_KEY}` },
      signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({
        model: "gpt-4o-mini",
        response_format: { type: "json_object" },
        temperature: 0.7,
        max_tokens: 3000,
        messages: [
          { role: "system", content: SISTEMA },
          { role: "user", content: montarPrompt(pedido) },
        ],
      }),
    });

    if (!resp.ok) {
      console.error("OpenAI HTTP", resp.status, await resp.text());
      // Mensagem genérica: não vaza detalhes internos nem do provedor.
      return json(req, { error: "A IA recusou a geração no momento. Tente novamente." }, 502);
    }

    const dados = await resp.json();
    const usage = dados.usage || {};
    const tokensIn = Number(usage.prompt_tokens || 0);
    const tokensOut = Number(usage.completion_tokens || 0);
    const custoBRL = Number(((tokensIn * PRECO_IN_USD) + (tokensOut * PRECO_OUT_USD)) * CAMBIO_BRL);

    let gerado: { titulo?: string; resumo?: string; conteudo_html?: string; tags?: string[] };
    try {
      gerado = JSON.parse(dados.choices?.[0]?.message?.content || "{}");
    } catch {
      return json(req, { error: "Resposta da IA em formato inesperado. Tente novamente." }, 502);
    }
    const conteudoHtml = String(gerado.conteudo_html || "").trim();
    if (conteudoHtml.length < 200) {
      return json(req, { error: "A IA devolveu um conteúdo incompleto. Tente novamente." }, 502);
    }

    const titulo = pedido.titulo || String(gerado.titulo || "Novo Sermão").slice(0, 200);
    const conteudoPlain = conteudoHtml.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const tags = Array.isArray(gerado.tags)
      ? gerado.tags.slice(0, 5).map((t) => String(t).toLowerCase().slice(0, 40))
      : [pedido.tema.toLowerCase()];

    /* A função devolve o sermão pronta; quem persiste é o cliente
       (React/estático) — evita duplicidade e mantém o RLS como fonte única. */
    const sermon = {
      id: crypto.randomUUID(),
      titulo,
      texto_biblico: pedido.texto_biblico,
      tema: pedido.tema,
      publico_alvo: pedido.publico_alvo,
      tipo_sermao: pedido.tipo_sermao,
      conteudo_html: conteudoHtml,
      conteudo_plain: conteudoPlain.slice(0, 2000),
      tags,
      gerado_ia: true,
      status_pregado: false,
      data_criacao: new Date().toISOString(),
      data_pregado: null,
      local_pregado: "",
    };

    await registrarConsumo(auth.supabase, auth.user.id, tokensIn, tokensOut, custoBRL);

    return json(req, {
      success: true,
      sermon,
      requer_revisao: true,
      usage: { prompt_tokens: tokensIn, completion_tokens: tokensOut, total_tokens: tokensIn + tokensOut },
      custo_brl: Number(custoBRL.toFixed(4)),
      limite: { usado: chamadas + 1, max: limite, plano },
    });
  } catch (e) {
    console.error("generate-sermon erro:", e);
    return json(req, { error: "Erro interno ao gerar o sermão." }, 500);
  }
});
