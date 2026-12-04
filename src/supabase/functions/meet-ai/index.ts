// =============================================================================
// SUPABASE EDGE FUNCTION — meet-ai
// -----------------------------------------------------------------------------
// Meet AI real: recebe o áudio da sessão de aconselhamento, transcreve com
// Whisper (diarização aproximada via análise) e devolve um relatório pastoral
// confidencial (resumo, sentimento, score, picos, orientações, risco).
//
// Ações (body.acao):
//   status · processar (áudio) · analisar (texto) · listar · obter · excluir
//
// Segurança e LGPD:
//   · JWT obrigatório em todas as ações (nunca service role no cliente);
//   · `consentimento: true` obrigatório para gravar/analisar;
//   · fair-use diário por plano (meet_sessoes do dia);
//   · retenção configurável (padrão 90 dias) e exclusão pelo próprio pastor;
//   · o áudio NÃO é persistido — só a transcrição e o relatório.
//
// Secrets:
//   OPENAI_API_KEY=sk-...        (Whisper + análise)
//   ALLOWED_ORIGIN=https://...
//
// Deploy: supabase functions deploy meet-ai
// =============================================================================
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { diaEmSaoPaulo } from "../_shared/datas.ts";
import {
  MAX_AUDIO_BASE64,
  custoMeetBRL,
  limiteDoPlano,
  mensagemLimite,
  montarPromptMeet,
  normalizarRelatorio,
  normalizarRetencao,
  normalizarTurnos,
  validarDuracao,
  SISTEMA_MEET,
} from "../_shared/meet.ts";

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const MODELO_ASR = "whisper-1";
const MODELO_ANALISE = "gpt-4o-mini";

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
  if (ok) base["Access-Control-Allow-Origin"] = origem;
  return base;
}

function json(req: Request, corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), { status, headers: cabecalhos(req) });
}

type Responder = (corpo: unknown, status?: number) => Response;

/* -------------------------------------------------------------- auth ----- */
async function autenticar(req: Request) {
  const authHeader = req.headers.get("Authorization") || "";
  const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!bearer) return null;
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error } = await supabase.auth.getUser();
  return error || !user ? null : { userId: user.id, supabase };
}

/* ------------------------------------------------------------ uso/plano -- */
async function contextoUso(supabase: any, userId: string) {
  const [{ data: perfil }, { count }] = await Promise.all([
    supabase.from("profiles").select("plano").eq("id", userId).maybeSingle(),
    (async () => {
      const { inicio, fim } = diaEmSaoPaulo();
      return supabase.from("meet_sessoes")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("criado_em", inicio)
        .lt("criado_em", fim);
    })(),
  ]);
  const plano = String(perfil?.plano || "offline");
  const limite = limiteDoPlano(plano);
  const usadas = Number(count || 0);
  return { plano, limite, usadas, restantes: Math.max(0, limite - usadas) };
}

/* ----------------------------------------------------------- OpenAI ------ */
function base64ParaBytes(base64: string): Uint8Array {
  const limpo = base64.includes(",") ? base64.slice(base64.indexOf(",") + 1) : base64;
  const bin = atob(limpo.replace(/\s+/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function extensaoDoMime(mime: string): string {
  if (mime.includes("mp4") || mime.includes("m4a")) return "mp4";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("wav")) return "wav";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  return "webm";
}

async function transcrever(audio: Uint8Array, mime: string): Promise<string> {
  const tipo = mime || "audio/webm";
  const form = new FormData();
  form.append("file", new Blob([audio], { type: tipo }), `sessao.${extensaoDoMime(tipo)}`);
  form.append("model", MODELO_ASR);
  form.append("language", "pt");
  form.append("response_format", "json");
  form.append("temperature", "0");

  const r = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
    body: form,
    signal: AbortSignal.timeout(120_000),
  });
  const texto = await r.text();
  let corpo: any;
  try { corpo = JSON.parse(texto); } catch { corpo = null; }
  if (!r.ok) {
    const detalhe = corpo?.error?.message || `HTTP ${r.status}`;
    throw new Error(`Transcrição falhou: ${detalhe}`);
  }
  return String(corpo?.text || "").trim();
}

interface Analise {
  relatorio: ReturnType<typeof normalizarRelatorio>;
  turnos: ReturnType<typeof normalizarTurnos>;
  tokensIn: number;
  tokensOut: number;
}

async function analisar(transcricao: string, info: { membro?: string; duracaoSeg?: number }): Promise<Analise> {
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODELO_ANALISE,
      temperature: 0.2,
      max_tokens: 1800,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SISTEMA_MEET },
        { role: "user", content: montarPromptMeet(transcricao, info) },
      ],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  const texto = await r.text();
  let corpo: any;
  try { corpo = JSON.parse(texto); } catch { corpo = null; }
  if (!r.ok) {
    const detalhe = corpo?.error?.message || `HTTP ${r.status}`;
    throw new Error(`Análise falhou: ${detalhe}`);
  }

  const conteudo = String(corpo?.choices?.[0]?.message?.content || "{}");
  let bruto: any = {};
  try { bruto = JSON.parse(conteudo); } catch { bruto = {}; }
  return {
    relatorio: normalizarRelatorio(bruto, transcricao),
    turnos: normalizarTurnos(bruto.turnos, transcricao),
    tokensIn: Number(corpo?.usage?.prompt_tokens || 0),
    tokensOut: Number(corpo?.usage?.completion_tokens || 0),
  };
}

/* ---------------------------------------------------------- persistência -- */
interface SalvarParams {
  userId: string;
  supabase: any;
  atendimentoId?: string | null;
  membroNome: string;
  origem: "audio" | "texto";
  duracaoSeg: number;
  transcricao: string;
  analise: Analise;
  retencaoDias: number;
  segundosAsr: number;
}

async function salvarSessao(p: SalvarParams) {
  const { relatorio, turnos, tokensIn, tokensOut } = p.analise;
  const custo = custoMeetBRL(p.segundosAsr, tokensIn, tokensOut);
  const expira = new Date(Date.now() + p.retencaoDias * 86_400_000).toISOString();
  const { data, error } = await p.supabase.from("meet_sessoes").insert({
    user_id: p.userId,
    atendimento_id: p.atendimentoId || null,
    membro_nome: p.membroNome.slice(0, 160),
    origem: p.origem,
    consentimento: true,
    consentimento_em: new Date().toISOString(),
    duracao_seg: Math.max(0, Math.round(p.duracaoSeg)),
    transcricao: p.transcricao,
    resumo: relatorio.resumo,
    sentimento: relatorio.sentimento,
    score: relatorio.score,
    risco: relatorio.risco,
    relatorio: { ...relatorio, turnos },
    modelo_asr: p.origem === "audio" ? MODELO_ASR : null,
    modelo_analise: MODELO_ANALISE,
    tokens_in: tokensIn,
    tokens_out: tokensOut,
    custo_brl: custo,
    retencao_dias: p.retencaoDias,
    expira_em: expira,
  }).select("*").single();
  if (error) throw new Error(error.message);
  return { ...data, relatorio: { ...relatorio, turnos } };
}

async function validarAtendimento(supabase: any, userId: string, atendimentoId?: string | null) {
  if (!atendimentoId) return true;
  const { data } = await supabase.from("atendimentos")
    .select("id").eq("id", atendimentoId).eq("user_id", userId).maybeSingle();
  return Boolean(data);
}

/* ------------------------------------------------------------- ações ----- */
interface CorpoMeet {
  acao?: string;
  audioBase64?: string;
  mimeType?: string;
  duracaoSeg?: number;
  consentimento?: boolean;
  membroNome?: string;
  atendimentoId?: string;
  retencaoDias?: number;
  transcricao?: string;
  id?: string;
}

async function acaoStatus(resp: Responder, auth: any): Promise<Response> {
  const uso = await contextoUso(auth.supabase, auth.userId);
  return resp({
    ok: true,
    configurado: Boolean(OPENAI_API_KEY),
    ...uso,
    retencaoDias: 90,
    limites: { premium: 2, igreja: 5 },
  });
}

async function acaoProcessar(resp: Responder, auth: any, body: CorpoMeet): Promise<Response> {
  if (!OPENAI_API_KEY) return resp({ ok: false, erro: "Meet AI não configurado no servidor.", configurado: false }, 503);
  if (body.consentimento !== true) {
    return resp({ ok: false, erro: "Registre o consentimento do membro antes de gravar a sessão." }, 400);
  }

  const erroDuracao = validarDuracao(body.duracaoSeg);
  if (erroDuracao) return resp({ ok: false, erro: erroDuracao }, 400);

  const base64 = String(body.audioBase64 || "");
  if (!base64) return resp({ ok: false, erro: "Áudio da sessão ausente." }, 400);
  if (base64.length > MAX_AUDIO_BASE64) {
    return resp({ ok: false, erro: "Áudio acima do limite de ~10 MB. Divida a sessão." }, 413);
  }

  if (!(await validarAtendimento(auth.supabase, auth.userId, body.atendimentoId))) {
    return resp({ ok: false, erro: "Atendimento não encontrado." }, 404);
  }

  const uso = await contextoUso(auth.supabase, auth.userId);
  if (uso.restantes <= 0) return resp({ ok: false, erro: mensagemLimite(uso.plano), ...uso }, 429);

  try {
    const audio = base64ParaBytes(base64);
    const transcricao = await transcrever(audio, String(body.mimeType || "audio/webm"));
    if (transcricao.length < 20) {
      return resp({ ok: false, erro: "Não foi possível transcrever a sessão. Verifique o microfone." }, 422);
    }

    const analise = await analisar(transcricao, {
      membro: body.membroNome,
      duracaoSeg: Number(body.duracaoSeg),
    });
    const sessao = await salvarSessao({
      userId: auth.userId,
      supabase: auth.supabase,
      atendimentoId: body.atendimentoId,
      membroNome: String(body.membroNome || ""),
      origem: "audio",
      duracaoSeg: Number(body.duracaoSeg || 0),
      transcricao,
      analise,
      retencaoDias: normalizarRetencao(body.retencaoDias),
      segundosAsr: Number(body.duracaoSeg || 0),
    });

    return resp({
      ok: true,
      sessao,
      transcricao,
      relatorio: sessao.relatorio,
      uso: { ...uso, usadas: uso.usadas + 1, restantes: Math.max(0, uso.restantes - 1) },
    });
  } catch (e) {
    console.error("meet-ai processar:", e);
    return resp({ ok: false, erro: String((e as Error).message || "Falha ao processar a sessão.") }, 502);
  }
}

async function acaoAnalisar(resp: Responder, auth: any, body: CorpoMeet): Promise<Response> {
  if (!OPENAI_API_KEY) return resp({ ok: false, erro: "Meet AI não configurado no servidor.", configurado: false }, 503);
  if (body.consentimento !== true) {
    return resp({ ok: false, erro: "Registre o consentimento do membro antes de analisar a sessão." }, 400);
  }

  const transcricao = String(body.transcricao || "").replace(/\s+/g, " ").trim();
  if (transcricao.length < 40) {
    return resp({ ok: false, erro: "Transcrição muito curta para análise (mínimo 40 caracteres)." }, 400);
  }
  if (transcricao.length > 24_000) {
    return resp({ ok: false, erro: "Transcrição acima de 24.000 caracteres." }, 413);
  }
  if (!(await validarAtendimento(auth.supabase, auth.userId, body.atendimentoId))) {
    return resp({ ok: false, erro: "Atendimento não encontrado." }, 404);
  }

  const uso = await contextoUso(auth.supabase, auth.userId);
  if (uso.restantes <= 0) return resp({ ok: false, erro: mensagemLimite(uso.plano), ...uso }, 429);

  try {
    const analise = await analisar(transcricao, { membro: body.membroNome });
    const sessao = await salvarSessao({
      userId: auth.userId,
      supabase: auth.supabase,
      atendimentoId: body.atendimentoId,
      membroNome: String(body.membroNome || ""),
      origem: "texto",
      duracaoSeg: Number(body.duracaoSeg || 0),
      transcricao,
      analise,
      retencaoDias: normalizarRetencao(body.retencaoDias),
      segundosAsr: 0,
    });
    return resp({
      ok: true,
      sessao,
      transcricao,
      relatorio: sessao.relatorio,
      uso: { ...uso, usadas: uso.usadas + 1, restantes: Math.max(0, uso.restantes - 1) },
    });
  } catch (e) {
    console.error("meet-ai analisar:", e);
    return resp({ ok: false, erro: String((e as Error).message || "Falha ao analisar a sessão.") }, 502);
  }
}

async function acaoListar(resp: Responder, auth: any): Promise<Response> {
  const { data, error } = await auth.supabase.from("meet_sessoes")
    .select("id, membro_nome, origem, duracao_seg, resumo, sentimento, score, risco, criado_em, expira_em")
    .eq("user_id", auth.userId)
    .gt("expira_em", new Date().toISOString())
    .order("criado_em", { ascending: false })
    .limit(50);
  if (error) return resp({ ok: false, erro: error.message }, 500);
  return resp({ ok: true, sessoes: data || [] });
}

async function acaoObter(resp: Responder, auth: any, body: CorpoMeet): Promise<Response> {
  if (!body.id) return resp({ ok: false, erro: "Sessão não informada." }, 400);
  const { data, error } = await auth.supabase.from("meet_sessoes")
    .select("*").eq("id", body.id).eq("user_id", auth.userId).maybeSingle();
  if (error) return resp({ ok: false, erro: error.message }, 500);
  if (!data) return resp({ ok: false, erro: "Sessão não encontrada." }, 404);
  return resp({ ok: true, sessao: data });
}

async function acaoExcluir(resp: Responder, auth: any, body: CorpoMeet): Promise<Response> {
  if (!body.id) return resp({ ok: false, erro: "Sessão não informada." }, 400);
  const { error } = await auth.supabase.from("meet_sessoes")
    .delete().eq("id", body.id).eq("user_id", auth.userId);
  if (error) return resp({ ok: false, erro: error.message }, 500);
  return resp({ ok: true });
}

/* --------------------------------------------------------------- rota ---- */
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cabecalhos(req) });
  try {
    const auth = await autenticar(req);
    if (!auth) return json(req, { ok: false, erro: "Não autorizado" }, 401);

    const body = (await req.json().catch(() => ({}))) as CorpoMeet;
    const acao = String(body.acao || "status");
    const resp: Responder = (corpo, status) => json(req, corpo, status);

    switch (acao) {
      case "status": return await acaoStatus(resp, auth);
      case "processar": return await acaoProcessar(resp, auth, body);
      case "analisar": return await acaoAnalisar(resp, auth, body);
      case "listar": return await acaoListar(resp, auth);
      case "obter": return await acaoObter(resp, auth, body);
      case "excluir": return await acaoExcluir(resp, auth, body);
      default: return json(req, { ok: false, erro: "Ação desconhecida." }, 400);
    }
  } catch (e) {
    console.error("meet-ai erro:", e);
    return json(req, { ok: false, erro: "Erro interno no Meet AI." }, 500);
  }
});
