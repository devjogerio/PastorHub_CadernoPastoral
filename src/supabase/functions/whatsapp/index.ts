// =============================================================================
// SUPABASE EDGE FUNCTION — whatsapp
// -----------------------------------------------------------------------------
// Integração com o WPPConnect Server (self-hosted, REST em /api/:session/*).
// Ações (body.acao):
//   status · templates · iniciar · qr · desconectar
//   enviar · listar · optout · agendar-hoje · processar
//
// Segurança: o cliente nunca vê o secret do WPPConnect. O servidor gera o
// token da sessão (generate-token), chama a API e guarda a fila em
// whatsapp_envios com idempotência e retry/backoff.
//
// Secrets:
//   WPPCONNECT_URL=https://wpp.suaigreja.com   (sem barra no final)
//   WPPCONNECT_SECRET=<SECRET_KEY do .env do servidor>
//   WPPCONNECT_SESSION=pastorhub               (opcional, padrão pastorhub)
//   WPP_WEBHOOK_SECRET=<aleatório>             (usado na URL do webhook)
//
// Deploy: supabase functions deploy whatsapp
// =============================================================================
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  atrasoRetentativa, diaEmSaoPaulo, idDaMensagem, mensagemLembrete, normalizarTelefone,
} from "../_shared/whatsapp.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const WPP_URL = (Deno.env.get("WPPCONNECT_URL") || "").replace(/\/+$/, "");
const WPP_SECRET = Deno.env.get("WPPCONNECT_SECRET") || "";
const WPP_SESSION = Deno.env.get("WPPCONNECT_SESSION") || "pastorhub";
const WEBHOOK_SECRET = Deno.env.get("WPP_WEBHOOK_SECRET") || "";

const MAX_TENTATIVAS = 3;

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

/** Resposta já vinculada ao Request atual (CORS correto sem repetir `req`). */
type Responder = (corpo: unknown, status?: number) => Response;

/* ------------------------------------------------------------ helpers ---- */
function wppConfigurado(): boolean {
  return Boolean(WPP_URL && WPP_SECRET);
}

/* Token de sessão do WPPConnect (bcrypt estável; cache em memória) */
let tokenCache: { valor: string; expira: number } | null = null;

async function tokenWpp(): Promise<string> {
  if (tokenCache && tokenCache.expira > Date.now()) return tokenCache.valor;
  const r = await fetch(`${WPP_URL}/api/${WPP_SESSION}/${WPP_SECRET}/generate-token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new Error(`WPPConnect recusou o secret (HTTP ${r.status}).`);
  const texto = await r.text();
  let dados: any;
  try { dados = JSON.parse(texto); } catch { dados = texto; }
  const token = typeof dados === "string" ? dados : (dados.token || dados.bearer || "");
  if (!token) throw new Error("WPPConnect não devolveu token de sessão.");
  tokenCache = { valor: token, expira: Date.now() + 30 * 60_000 };
  return token;
}

async function wpp(caminho: string, init: { method?: string; body?: unknown } = {}) {
  const token = await tokenWpp();
  const r = await fetch(`${WPP_URL}/api/${WPP_SESSION}${caminho}`, {
    method: init.method || "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(30_000),
  });
  const texto = await r.text();
  let corpo: any;
  try { corpo = JSON.parse(texto); } catch { corpo = texto; }
  return { ok: r.ok, status: r.status, corpo };
}

/** Normaliza o QR do WPPConnect (base64 puro ou data URL) para `data:image/png`. */
function qrDataUrl(valor: unknown): string | null {
  if (typeof valor !== "string" || !valor) return null;
  if (valor.startsWith("data:image/")) return valor;
  return `data:image/png;base64,${valor}`;
}

/** Busca binário (/qrcode-session devolve PNG, não JSON). */
async function wppQr(): Promise<{ ok: boolean; status: number; qrcode: string | null; corpo?: any }> {
  const token = await tokenWpp();
  const r = await fetch(`${WPP_URL}/api/${WPP_SESSION}/qrcode-session`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20_000),
  });
  const tipo = r.headers.get("content-type") || "";
  if (tipo.includes("image/")) {
    const bytes = new Uint8Array(await r.arrayBuffer());
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    return { ok: r.ok, status: r.status, qrcode: `data:${tipo.split(";")[0]};base64,${btoa(bin)}` };
  }
  const texto = await r.text();
  let corpo: any;
  try { corpo = JSON.parse(texto); } catch { corpo = texto; }
  return { ok: r.ok, status: r.status, qrcode: qrDataUrl(corpo?.qrcode), corpo };
}

/* -------------------------------------------------------------- auth ----- */
async function autenticar(req: Request) {
  const authHeader = req.headers.get("Authorization") || "";
  const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (SERVICE_KEY && bearer === SERVICE_KEY) {
    return { system: true as const, userId: null, supabase: null };
  }
  if (!bearer) return null;
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error } = await supabase.auth.getUser();
  return error || !user ? null : { system: false as const, userId: user.id, supabase };
}

function clienteServico() {
  if (!SERVICE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY ausente no servidor.");
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
}

async function ehAdmin(supabase: any, userId: string): Promise<boolean> {
  const { data } = await supabase.from("profiles")
    .select("*").eq("id", userId).maybeSingle();
  return data?.papel === "admin" || data?.role === "admin";
}

/* --------------------------------------------------------- fila/envio ---- */
async function emOptout(supabase: any, userId: string, telefone: string): Promise<boolean> {
  const { data } = await supabase
    .from("whatsapp_optout").select("telefone")
    .eq("user_id", userId).eq("telefone", telefone).maybeSingle();
  return Boolean(data);
}

async function enviarLinha(supabase: any, linha: any): Promise<{ ok: boolean; erro?: string }> {
  if (!wppConfigurado()) {
    await supabase.from("whatsapp_envios").update({
      status: "falhou", erro: "WPPCONNECT_URL/SECRET não configurados no servidor.",
      atualizado_em: new Date().toISOString(),
    }).eq("id", linha.id);
    return { ok: false, erro: "WhatsApp não configurado no servidor." };
  }
  try {
    const r = await wpp("/send-message", {
      method: "POST",
      // A versão atual do WPPConnect Server percorre o campo `phone`; enviar
      // uma string faria o laço percorrer caractere por caractere.
      body: { phone: [linha.telefone], message: linha.mensagem, isGroup: false },
    });
    if (!r.ok) throw new Error(`WPPConnect HTTP ${r.status}`);
    const agora = new Date().toISOString();
    await supabase.from("whatsapp_envios").update({
      status: "enviado",
      wpp_message_id: idDaMensagem(r.corpo),
      enviado_em: agora,
      atualizado_em: agora,
      erro: null,
    }).eq("id", linha.id);
    return { ok: true };
  } catch (e) {
    const tentativas = Number(linha.tentativas || 0) + 1;
    const definitivo = tentativas >= MAX_TENTATIVAS;
    const proxima = new Date(Date.now() + atrasoRetentativa(tentativas) * 60_000).toISOString();
    await supabase.from("whatsapp_envios").update({
      status: definitivo ? "falhou" : "fila",
      tentativas,
      proxima_tentativa: proxima,
      erro: String((e as Error).message || e).slice(0, 300),
      atualizado_em: new Date().toISOString(),
    }).eq("id", linha.id);
    return { ok: false, erro: String((e as Error).message || e) };
  }
}

async function processarFila(limite = 20) {
  const supabase = clienteServico();
  const agora = new Date().toISOString();
  const { data: linhas, error } = await supabase
    .from("whatsapp_envios")
    .select("id, user_id, telefone, mensagem, tentativas, status")
    .eq("status", "fila")
    .lte("proxima_tentativa", agora)
    .order("criado_em", { ascending: true })
    .limit(limite);
  if (error) throw new Error(error.message);

  let enviados = 0;
  let falhas = 0;
  for (const linha of linhas || []) {
    if (await emOptout(supabase, linha.user_id, linha.telefone)) {
      await supabase.from("whatsapp_envios").update({
        status: "cancelado", erro: "Telefone em opt-out.",
        atualizado_em: new Date().toISOString(),
      }).eq("id", linha.id);
      continue;
    }
    const r = await enviarLinha(supabase, linha);
    if (r.ok) enviados++; else falhas++;
  }
  return { processados: (linhas || []).length, enviados, falhas };
}

/* --------------------------------------------------------- templates ----- */
function templatesPadrao() {
  return [
    {
      id: "lembrete",
      nome: "Lembrete de atendimento",
      corpo: "Olá, {{nome}}! Lembrete do seu atendimento pastoral hoje às {{hora}}. Responda 1 para confirmar. Deus abençoe!",
    },
    {
      id: "confirmacao",
      nome: "Confirmação de presença",
      corpo: "Olá, {{nome}}! Seu atendimento pastoral está confirmado para {{data}} às {{hora}}. Até lá!",
    },
    {
      id: "visitacao",
      nome: "Visitação pastoral",
      corpo: "Olá, {{nome}}! O pastor passará para uma visita hoje às {{hora}}. Se precisar remarcar, responda esta mensagem.",
    },
    {
      id: "orao",
      nome: "Oração e palavra",
      corpo: "Olá, {{nome}}! Estamos orando por você. Se quiser compartilhar um pedido, responda esta mensagem. Deus abençoe!",
    },
  ];
}

/* ------------------------------------------------------------ ações ------ */
async function acaoStatus(resp: Responder): Promise<Response> {
  if (!wppConfigurado()) {
    return resp({ ok: false, configurado: false, status: "nao-configurado", sessao: WPP_SESSION });
  }
  try {
    const r = await wpp("/status-session");
    const status = String(r.corpo?.status || "desconhecido");
    return resp({
      ok: true,
      configurado: true,
      status,
      conectado: status.toUpperCase() === "CONNECTED",
      qrcode: qrDataUrl(r.corpo?.qrcode),
      sessao: WPP_SESSION,
    });
  } catch (e) {
    return resp({ ok: false, configurado: true, status: "offline", erro: String((e as Error).message || e) });
  }
}

async function acaoQr(resp: Responder): Promise<Response> {
  if (!wppConfigurado()) return resp({ ok: false, erro: "WPPConnect não configurado no servidor." }, 503);
  try {
    const r = await wppQr();
    return resp({ ok: r.ok, status: r.corpo?.status || (r.qrcode ? "qrcode" : ""), qrcode: r.qrcode });
  } catch (e) {
    return resp({ ok: false, erro: String((e as Error).message || e) }, 502);
  }
}

async function acaoIniciar(resp: Responder): Promise<Response> {
  if (!wppConfigurado()) return resp({ ok: false, erro: "WPPConnect não configurado no servidor." }, 503);
  const webhook = WEBHOOK_SECRET
    ? `${SUPABASE_URL}/functions/v1/whatsapp-webhook?token=${encodeURIComponent(WEBHOOK_SECRET)}`
    : undefined;
  try {
    const r = await wpp("/start-session", {
      method: "POST",
      body: webhook ? { webhook, waitQrCode: true } : { waitQrCode: true },
    });
    return resp({
      ok: r.ok,
      status: r.corpo?.status || "",
      qrcode: qrDataUrl(r.corpo?.qrcode || r.corpo?.urlcode),
      webhook: Boolean(webhook),
      erro: r.ok ? undefined : (r.corpo?.message || `HTTP ${r.status}`),
    });
  } catch (e) {
    return resp({ ok: false, erro: String((e as Error).message || e) }, 502);
  }
}

async function acaoDesconectar(resp: Responder): Promise<Response> {
  if (!wppConfigurado()) return resp({ ok: false, erro: "WPPConnect não configurado no servidor." }, 503);
  try {
    const r = await wpp("/close-session", { method: "POST" });
    return resp({ ok: r.ok, status: r.corpo?.status || "closed" });
  } catch (e) {
    return resp({ ok: false, erro: String((e as Error).message || e) }, 502);
  }
}

interface EnviarBody {
  telefone?: string;
  mensagem?: string;
  atendimentoId?: string;
  template?: string;
  agendadoPara?: string;
  idempotencyKey?: string;
}

async function acaoEnviar(resp: Responder, auth: any, body: EnviarBody): Promise<Response> {
  const telefone = normalizarTelefone(body.telefone);
  const mensagem = String(body.mensagem || "").trim();
  if (!telefone) return resp({ ok: false, erro: "Telefone inválido. Use DDD + número (ex.: 11 98765-4321)." }, 400);
  if (mensagem.length < 5) return resp({ ok: false, erro: "Mensagem vazia ou muito curta." }, 400);
  if (mensagem.length > 4096) return resp({ ok: false, erro: "Mensagem acima de 4096 caracteres." }, 413);

  const supabase = auth.supabase;
  if (await emOptout(supabase, auth.userId, telefone)) {
    return resp({ ok: false, erro: "Este telefone pediu para não receber mensagens (opt-out)." }, 409);
  }

  if (body.atendimentoId) {
    const { data: atendimento } = await supabase.from("atendimentos")
      .select("id").eq("id", body.atendimentoId).eq("user_id", auth.userId).maybeSingle();
    if (!atendimento) return resp({ ok: false, erro: "Atendimento não encontrado." }, 404);
  }

  const agendado = body.agendadoPara ? new Date(body.agendadoPara) : null;
  if (agendado && Number.isNaN(agendado.getTime())) {
    return resp({ ok: false, erro: "Data de agendamento inválida." }, 400);
  }

  const chave = body.idempotencyKey ||
    (body.atendimentoId
      ? `${body.atendimentoId}:${body.template || "livre"}:${new Date().toISOString().slice(0, 10)}`
      : crypto.randomUUID());

  const { data: existente } = await supabase
    .from("whatsapp_envios").select("id, status").eq("idempotency_key", chave).maybeSingle();
  if (existente) return resp({ ok: true, duplicado: true, id: existente.id, status: existente.status });

  const { data: criado, error } = await supabase.from("whatsapp_envios").insert({
    user_id: auth.userId,
    atendimento_id: body.atendimentoId || null,
    telefone,
    mensagem,
    template: body.template ? String(body.template).slice(0, 80) : null,
    status: "fila",
    proxima_tentativa: agendado ? agendado.toISOString() : new Date().toISOString(),
    idempotency_key: chave,
  }).select("id, status, proxima_tentativa").single();
  if (error) return resp({ ok: false, erro: "Erro ao enfileirar a mensagem." }, 500);

  if (agendado && agendado.getTime() > Date.now()) {
    return resp({ ok: true, agendado: true, id: criado.id, quando: criado.proxima_tentativa });
  }

  const servico = clienteServico();
  const { data: linha } = await servico.from("whatsapp_envios")
    .select("id, user_id, telefone, mensagem, tentativas, status").eq("id", criado.id).single();
  if (!linha) return resp({ ok: false, erro: "Mensagem não encontrada na fila." }, 500);
  const r = await enviarLinha(servico, linha);
  return resp({ ok: r.ok, id: criado.id, status: r.ok ? "enviado" : "fila", erro: r.erro }, r.ok ? 200 : 502);
}

async function acaoListar(resp: Responder, auth: any): Promise<Response> {
  const supabase = auth.supabase;
  const contagens: Record<string, number> = { total: 0, enviado: 0, entregue: 0, lido: 0, fila: 0, falhou: 0 };
  await Promise.all(
    Object.keys(contagens).map(async (status) => {
      if (status === "total") {
        const { count } = await supabase.from("whatsapp_envios")
          .select("id", { count: "exact", head: true }).eq("user_id", auth.userId);
        contagens.total = count || 0;
        return;
      }
      const { count } = await supabase.from("whatsapp_envios")
        .select("id", { count: "exact", head: true })
        .eq("user_id", auth.userId).eq("status", status);
      contagens[status] = count || 0;
    }),
  );

  const [{ data, error }, confirmadas] = await Promise.all([
    supabase.from("whatsapp_envios")
      .select("id, telefone, mensagem, template, status, tentativas, erro, criado_em, enviado_em, entregue_em, lido_em")
      .eq("user_id", auth.userId)
      .order("criado_em", { ascending: false })
      .limit(30),
    supabase.from("atendimentos")
      .select("id", { count: "exact", head: true })
      .eq("user_id", auth.userId).not("confirmado_em", "is", null),
  ]);
  if (error) return resp({ ok: false, erro: error.message }, 500);
  return resp({ ok: true, envios: data || [], resumo: contagens, confirmadas: confirmadas.count || 0 });
}

interface OptoutBody { subacao?: string; telefone?: string; motivo?: string }

async function acaoOptout(resp: Responder, auth: any, body: OptoutBody): Promise<Response> {
  const supabase = auth.supabase;
  if (body.subacao === "adicionar") {
    const telefone = normalizarTelefone(body.telefone);
    if (!telefone) return resp({ ok: false, erro: "Telefone inválido." }, 400);
    const { error } = await supabase.from("whatsapp_optout").upsert({
      user_id: auth.userId, telefone, motivo: String(body.motivo || "").slice(0, 200),
    }, { onConflict: "user_id,telefone" });
    return error ? resp({ ok: false, erro: error.message }, 500) : resp({ ok: true });
  }
  if (body.subacao === "remover") {
    const telefone = normalizarTelefone(body.telefone);
    if (!telefone) return resp({ ok: false, erro: "Telefone inválido." }, 400);
    const { error } = await supabase.from("whatsapp_optout")
      .delete().eq("user_id", auth.userId).eq("telefone", telefone);
    return error ? resp({ ok: false, erro: error.message }, 500) : resp({ ok: true });
  }
  const { data, error } = await supabase.from("whatsapp_optout")
    .select("telefone, motivo, criado_em").eq("user_id", auth.userId)
    .order("criado_em", { ascending: false });
  return error ? resp({ ok: false, erro: error.message }, 500) : resp({ ok: true, optout: data || [] });
}

async function acaoAgendarHoje(resp: Responder, auth: any): Promise<Response> {
  const supabase = clienteServico();
  const { dia, inicio, fim } = diaEmSaoPaulo();

  let consulta = supabase.from("atendimentos")
    .select("id, user_id, nome_fiel, data_atendimento, telefone")
    .gte("data_atendimento", inicio)
    .lt("data_atendimento", fim)
    .not("telefone", "is", null)
    .neq("status", "cancelado");
  if (!auth.system) consulta = consulta.eq("user_id", auth.userId);

  const { data: atendimentos, error } = await consulta.limit(100);
  if (error) return resp({ ok: false, erro: error.message }, 500);

  let enfileirados = 0;
  let ignorados = 0;
  for (const at of atendimentos || []) {
    const telefone = normalizarTelefone(at.telefone);
    if (!telefone) { ignorados++; continue; }
    if (await emOptout(supabase, at.user_id, telefone)) { ignorados++; continue; }
    const mensagem = mensagemLembrete(at.nome_fiel, at.data_atendimento);
    const { error: erroInsert } = await supabase.from("whatsapp_envios").insert({
      user_id: at.user_id,
      atendimento_id: at.id,
      telefone,
      mensagem,
      template: "lembrete",
      status: "fila",
      idempotency_key: `${at.id}:lembrete:${dia}`,
    });
    if (erroInsert?.code === "23505") { ignorados++; continue; }
    if (erroInsert) { ignorados++; continue; }
    enfileirados++;
  }

  let envio = { processados: 0, enviados: 0, falhas: 0 };
  if (enfileirados > 0 && SERVICE_KEY) {
    try { envio = await processarFila(100); } catch { /* fila fica para o próximo cron */ }
  }
  return resp({ ok: true, dia, enfileirados, ignorados, ...envio });
}

/* --------------------------------------------------------------- rota ---- */
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cabecalhos(req) });
  try {
    const auth = await autenticar(req);
    if (!auth) return json(req, { ok: false, erro: "Não autorizado" }, 401);
    const body = (await req.json().catch(() => ({}))) as { acao?: string } & EnviarBody & OptoutBody;
    const acao = String(body.acao || "status");
    const resp: Responder = (corpo, status) => json(req, corpo, status);

    if (acao === "processar") {
      if (!auth.system) return json(req, { ok: false, erro: "Ação exclusiva do agendador." }, 403);
      return json(req, { ok: true, ...(await processarFila()) });
    }

    if (acao === "agendar-hoje") return await acaoAgendarHoje(resp, auth);
    if (auth.system) return json(req, { ok: false, erro: "Ação exige usuário autenticado." }, 403);

    if (acao === "status") return await acaoStatus(resp);
    if (acao === "templates") return json(req, { ok: true, templates: templatesPadrao() });

    if (acao === "iniciar" || acao === "qr" || acao === "desconectar") {
      if (!(await ehAdmin(auth.supabase, auth.userId))) {
        return json(req, { ok: false, erro: "Apenas administradores podem gerenciar a conexão." }, 403);
      }
      if (acao === "iniciar") return await acaoIniciar(resp);
      if (acao === "qr") return await acaoQr(resp);
      return await acaoDesconectar(resp);
    }

    switch (acao) {
      case "enviar": return await acaoEnviar(resp, auth, body);
      case "listar": return await acaoListar(resp, auth);
      case "optout": return await acaoOptout(resp, auth, body);
      default: return json(req, { ok: false, erro: "Ação desconhecida." }, 400);
    }
  } catch (e) {
    console.error("whatsapp erro:", e);
    return json(req, { ok: false, erro: "Erro interno no WhatsApp." }, 500);
  }
});
