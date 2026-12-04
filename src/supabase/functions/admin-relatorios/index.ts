// =============================================================================
// SUPABASE EDGE FUNCTION — admin-relatorios (F6.1/F6.3)
// -----------------------------------------------------------------------------
// Métricas da proposta e observabilidade de custo, agregando tabelas de todos
// os tenants (service role). Acesso exclusivo de `profiles.papel = 'admin'`.
//
// Ações (body.acao):
//   metricas    · usuários, assinaturas/MRR/churn, beta, WhatsApp, custo de IA
//   consumo-ia  · série diária de ia_consumo dos últimos N dias (padrão 7)
//
// Secrets:
//   ALERTA_CUSTO_IA_BRL=200   (limite mensal para o alerta; opcional)
//
// Deploy: supabase functions deploy admin-relatorios
// =============================================================================
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { erroEvento, logEvento } from "../_shared/logs.ts";
import {
  alertaDeCusto,
  churnPercent,
  limiteCustoIA,
  serieDeConsumo,
  somaConsumo,
  type LinhaConsumo,
} from "../_shared/relatorios.ts";
import { mrrBRL } from "../_shared/pagamentos.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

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

/* ------------------------------------------------------------ auth ------- */
async function autenticar(req: Request) {
  const authHeader = req.headers.get("Authorization") || "";
  const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!bearer) return null;
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  const { data: perfil } = await supabase.from("profiles")
    .select("papel, role").eq("id", user.id).maybeSingle();
  const admin = perfil?.papel === "admin" || perfil?.role === "admin";
  return admin ? { userId: user.id } : null;
}

function clienteServico() {
  if (!SERVICE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY ausente no servidor.");
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
}

async function contar(supabase: any, tabela: string, filtro: Record<string, unknown> = {}): Promise<number> {
  let consulta = supabase.from(tabela).select("id", { count: "exact", head: true });
  for (const [coluna, valor] of Object.entries(filtro)) consulta = consulta.eq(coluna, valor);
  const { count } = await consulta;
  return Number(count || 0);
}

/* ------------------------------------------------------------- métricas -- */
async function acaoMetricas(req: Request, userId: string): Promise<Response> {
  const supabase = clienteServico();
  const limiteCusto = limiteCustoIA(Deno.env.get("ALERTA_CUSTO_IA_BRL"));
  const trintaDiasAtras = new Date(Date.now() - 30 * 86_400_000).toISOString();

  const [
    usuarios, novos30d, listaAssinaturas, betaTotal, betaConvidados,
    waEnviados, waFalhas, waConfirmadas, consumoLinhas,
  ] = await Promise.all([
    contar(supabase, "profiles"),
    (async () => {
      const { count } = await supabase.from("profiles")
        .select("id", { count: "exact", head: true }).gte("criado_em", trintaDiasAtras);
      return Number(count || 0);
    })(),
    supabase.from("assinaturas").select("plano, ciclo, status, valor"),
    contar(supabase, "beta_inscricoes"),
    contar(supabase, "beta_inscricoes", { status: "convidado" }),
    (async () => {
      const { count } = await supabase.from("whatsapp_envios")
        .select("id", { count: "exact", head: true })
        .in("status", ["enviado", "entregue", "lido"]).gte("criado_em", trintaDiasAtras);
      return Number(count || 0);
    })(),
    (async () => {
      const { count } = await supabase.from("whatsapp_envios")
        .select("id", { count: "exact", head: true })
        .eq("status", "falhou").gte("criado_em", trintaDiasAtras);
      return Number(count || 0);
    })(),
    (async () => {
      const { count } = await supabase.from("atendimentos")
        .select("id", { count: "exact", head: true }).not("confirmado_em", "is", null);
      return Number(count || 0);
    })(),
    supabase.from("ia_consumo").select("dia, chamadas, custo_brl").gte("dia", new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)),
  ]);

  const assinaturas = listaAssinaturas.data || [];
  const porStatus: Record<string, number> = {};
  for (const item of assinaturas) porStatus[item.status] = (porStatus[item.status] || 0) + 1;
  const mrr = mrrBRL(assinaturas);
  const { custo, chamadas } = somaConsumo(consumoLinhas.data || []);
  const alertaCusto = alertaDeCusto(custo, limiteCusto);

  const alertas: Array<{ nivel: string; mensagem: string }> = [];
  if (alertaCusto.nivel !== "ok") alertas.push(alertaCusto);
  if (porStatus.atrasada || porStatus.bloqueada) {
    alertas.push({
      nivel: "atencao",
      mensagem: `Assinaturas inadimplentes: ${(porStatus.atrasada || 0) + (porStatus.bloqueada || 0)}.`,
    });
  }
  if (waFalhas > 10) {
    alertas.push({ nivel: "atencao", mensagem: `WhatsApp com ${waFalhas} falhas de envio em 30 dias.` });
  }

  logEvento("admin-relatorios", "metricas", {
    admin: userId, usuarios, mrr, custo_ia_30d: custo,
  });

  return json(req, {
    ok: true,
    usuarios: { total: usuarios, novos30d },
    assinaturas: {
      total: assinaturas.length,
      porStatus,
      ativas: porStatus.ativa || 0,
      mrr,
      churn: churnPercent(porStatus.cancelada || 0, porStatus.ativa || 0),
    },
    beta: { total: betaTotal, convidados: betaConvidados },
    whatsapp: { enviados30d: waEnviados, falhas30d: waFalhas, confirmacoes: waConfirmadas },
    ia: {
      custo30d: custo,
      chamadas30d: chamadas,
      limite: limiteCusto,
      alerta: alertaCusto,
    },
    alertas,
  });
}

async function acaoConsumo(req: Request, userId: string, dias: number): Promise<Response> {
  const supabase = clienteServico();
  const desde = new Date(Date.now() - Math.max(1, Math.min(90, dias)) * 86_400_000)
    .toISOString().slice(0, 10);
  const { data, error } = await supabase.from("ia_consumo")
    .select("dia, chamadas, tokens_in, tokens_out, custo_brl")
    .gte("dia", desde)
    .order("dia", { ascending: true });
  if (error) return json(req, { ok: false, erro: error.message }, 500);
  const linhas = (data || []) as LinhaConsumo[];
  const serie = serieDeConsumo(linhas, Math.max(dias, 7));
  logEvento("admin-relatorios", "consumo-ia", { admin: userId, dias, pontos: serie.length });
  return json(req, { ok: true, serie, total: somaConsumo(linhas) });
}

/* --------------------------------------------------------------- rota ---- */
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cabecalhos(req) });
  try {
    const auth = await autenticar(req);
    if (!auth) return json(req, { ok: false, erro: "Apenas administradores." }, 403);

    const body = (await req.json().catch(() => ({}))) as { acao?: string; dias?: number };
    const acao = String(body.acao || "metricas");

    if (acao === "consumo-ia") return await acaoConsumo(req, auth.userId, Number(body.dias) || 7);
    if (acao === "metricas") return await acaoMetricas(req, auth.userId);
    return json(req, { ok: false, erro: "Ação desconhecida." }, 400);
  } catch (e) {
    erroEvento("admin-relatorios", "rota", e);
    return json(req, { ok: false, erro: "Erro interno nos relatórios." }, 500);
  }
});
