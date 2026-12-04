// =============================================================================
// SUPABASE EDGE FUNCTION — pagamentos-webhook
// -----------------------------------------------------------------------------
// Recebe webhooks do Asaas e do Mercado Pago e concilia assinaturas/cobranças.
//
// Segurança (camadas):
//   · `?token=<PAG_WEBHOOK_SECRET>` na URL (deploy com --no-verify-jwt);
//   · Asaas: cabeçalho `asaas-access-token` quando o gateway o envia;
//   · Mercado Pago: HMAC-SHA256 do `x-signature` (ts + request-id + data.id).
//
// Idempotência: `pagamentos_eventos` com UNIQUE (gateway, evento_id) —
// reentregas retornam { ok: true, duplicado: true } sem tocar os dados.
//
// Secrets:
//   PAG_WEBHOOK_SECRET=<aleatório>
//   MERCADOPAGO_ACCESS_TOKEN=...            (consulta do pagamento)
//   MERCADOPAGO_WEBHOOK_SECRET=...          (chave secreta do webhook MP)
//
// Deploy: supabase functions deploy pagamentos-webhook --no-verify-jwt
// =============================================================================
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  manifestoAssinaturaMP,
  normalizarCiclo,
  parseEventoAsaas,
  parseNotificacaoMP,
  proximaCobranca,
  separarAssinaturaMP,
  statusAssinaturaDe,
  statusCobrancaDe,
} from "../_shared/pagamentos.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const WEBHOOK_SECRET = Deno.env.get("PAG_WEBHOOK_SECRET") || "";
const MP_TOKEN = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN") || "";
const MP_WEBHOOK_SECRET = Deno.env.get("MERCADOPAGO_WEBHOOK_SECRET") || "";

function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function clienteServico() {
  if (!SERVICE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY ausente no servidor.");
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
}

/* ------------------------------------------------------------- assinatura -- */
async function assinaturaValidaMP(req: Request, id: string): Promise<boolean> {
  if (!MP_WEBHOOK_SECRET) return true; // sem segredo, vale o token da URL
  const partes = separarAssinaturaMP(req.headers.get("x-signature") || "");
  if (!partes) return false;
  const requestId = req.headers.get("x-request-id") || "";
  const manifest = manifestoAssinaturaMP(id, requestId, partes.ts);
  const chave = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(MP_WEBHOOK_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const assinado = await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(manifest));
  const hex = Array.from(new Uint8Array(assinado))
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex === partes.v1.toLowerCase();
}

/* ------------------------------------------------------------ conciliação -- */
async function registrarEvento(
  supabase: any,
  gateway: string,
  eventoId: string,
  tipo: string,
  payload: unknown,
  resultado: string,
): Promise<{ duplicado: boolean }> {
  const { error } = await supabase.from("pagamentos_eventos").insert({
    gateway,
    evento_id: eventoId,
    tipo,
    payload: payload as any,
    resultado,
    processado: true,
  });
  if (error?.code === "23505") return { duplicado: true };
  if (error) throw new Error(error.message);
  return { duplicado: false };
}

async function cobrancaPorId(supabase: any, gateway: string, gatewayCobrancaId: string) {
  const { data } = await supabase.from("pagamentos_cobrancas")
    .select("id, user_id, assinatura_id, status")
    .eq("gateway", gateway)
    .eq("gateway_cobranca_id", gatewayCobrancaId)
    .maybeSingle();
  return data || null;
}

async function aplicarStatus(
  supabase: any,
  cobranca: { id: string; assinatura_id: string | null },
  status: ReturnType<typeof statusCobrancaDe>,
  pagoEm: string | null,
): Promise<void> {
  const agora = new Date().toISOString();
  await supabase.from("pagamentos_cobrancas").update({
    status,
    pago_em: status === "paga" || status === "confirmada" ? (pagoEm || agora) : null,
    atualizado_em: agora,
  }).eq("id", cobranca.id);

  if (!cobranca.assinatura_id) return;
  const { data: assinatura } = await supabase.from("assinaturas")
    .select("id, ciclo").eq("id", cobranca.assinatura_id).maybeSingle();
  if (!assinatura) return;

  if (status === "paga" || status === "confirmada") {
    await supabase.from("assinaturas").update({
      status: "ativa",
      regularizado_em: agora,
      bloqueado_em: null,
      proxima_cobranca_em: proximaCobranca(normalizarCiclo(assinatura.ciclo)),
      atualizado_em: agora,
    }).eq("id", assinatura.id);
    return;
  }
  if (status === "reembolsada" || status === "cancelada") {
    await supabase.from("assinaturas").update({
      status: statusAssinaturaDe(status),
      atualizado_em: agora,
    }).eq("id", assinatura.id);
    return;
  }
  if (status === "atrasada") {
    await supabase.from("assinaturas").update({
      status: "atrasada",
      atualizado_em: agora,
    }).eq("id", assinatura.id);
  }
}

/* ------------------------------------------------------------------ Asaas -- */
async function processarAsaas(supabase: any, payload: unknown): Promise<Response> {
  const evento = parseEventoAsaas(payload);
  if (!evento) return json({ ok: true, ignorado: "payload sem payment.id" });

  const status = evento.status;
  const pagoEm: string | null = (payload as any)?.payment?.paymentDate || null;

  const cobranca = await cobrancaPorId(supabase, "asaas", evento.cobrancaId);
  if (!cobranca) return json({ ok: true, ignorado: "cobranca nao encontrada" });

  if (status) await aplicarStatus(supabase, cobranca, status, pagoEm);
  const { duplicado } = await registrarEvento(
    supabase, "asaas", evento.eventoId, evento.tipo, payload,
    status || "sem-status",
  );
  return json({ ok: true, duplicado, status });
}

/* ----------------------------------------------------------- Mercado Pago -- */
async function buscarPagamentoMP(id: string) {
  return httpMP(`/v1/payments/${id}`);
}

async function buscarPreapprovalMP(id: string) {
  return httpMP(`/preapproval/${id}`);
}

async function httpMP(caminho: string): Promise<any> {
  const r = await fetch(`https://api.mercadopago.com${caminho}`, {
    headers: { Authorization: `Bearer ${MP_TOKEN}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!r.ok) throw new Error(`Mercado Pago HTTP ${r.status}`);
  return r.json();
}

async function processarMercadoPago(supabase: any, req: Request, payload: unknown): Promise<Response> {
  const notificacao = parseNotificacaoMP(payload);
  if (!notificacao) return json({ ok: true, ignorado: "notificacao sem id" });

  if (!(await assinaturaValidaMP(req, notificacao.id))) {
    return json({ ok: false, erro: "Assinatura do webhook inválida." }, 401);
  }

  if (notificacao.tipo === "preapproval") {
    const dados = await buscarPreapprovalMP(notificacao.id);
    const cobranca = await cobrancaPorId(supabase, "mercadopago", notificacao.id);
    const status = String(dados?.status || "");
    if (cobranca) {
      const statusCobranca = status === "authorized"
        ? "paga" as const
        : status === "cancelled" ? "cancelada" as const : "pendente" as const;
      await aplicarStatus(supabase, cobranca, statusCobranca, null);
    }
    if (dados?.external_reference) {
      const mapa: Record<string, string> = {
        authorized: "ativa",
        cancelled: "cancelada",
        paused: "pendente",
      };
      const novo = mapa[status];
      if (novo) {
        await supabase.from("assinaturas").update({
          status: novo,
          atualizado_em: new Date().toISOString(),
        }).eq("id", dados.external_reference);
      }
    }
    const { duplicado } = await registrarEvento(
      supabase, "mercadopago", `preapproval:${notificacao.id}`, "preapproval", payload, status,
    );
    return json({ ok: true, duplicado, status });
  }

  const pagamento = await buscarPagamentoMP(notificacao.id);
  const status = statusCobrancaDe("mercadopago", pagamento?.status);
  const cobranca = await cobrancaPorId(supabase, "mercadopago", String(pagamento?.id || ""));
  if (cobranca) await aplicarStatus(supabase, cobranca, status, pagamento?.date_approved || null);

  // Assinatura criada por Pix: localiza pela external_reference (id da assinatura).
  if (!cobranca && pagamento?.external_reference) {
    const { data: assinatura } = await supabase.from("assinaturas")
      .select("id, user_id, ciclo").eq("id", pagamento.external_reference).maybeSingle();
    if (assinatura) {
      await supabase.from("pagamentos_cobrancas").insert({
        assinatura_id: assinatura.id,
        user_id: assinatura.user_id,
        gateway: "mercadopago",
        gateway_cobranca_id: String(pagamento.id),
        descricao: pagamento?.description || "PastorHub",
        valor: Number(pagamento?.transaction_amount || 0),
        status,
        pago_em: pagamento?.date_approved || null,
      });
      if (status === "paga" || status === "confirmada") {
        await supabase.from("assinaturas").update({
          status: "ativa",
          regularizado_em: new Date().toISOString(),
          bloqueado_em: null,
          proxima_cobranca_em: proximaCobranca(normalizarCiclo(assinatura.ciclo)),
          atualizado_em: new Date().toISOString(),
        }).eq("id", assinatura.id);
      }
    }
  }

  const { duplicado } = await registrarEvento(
    supabase, "mercadopago", `payment:${notificacao.id}`, "payment", payload, String(pagamento?.status || ""),
  );
  return json({ ok: true, duplicado, status });
}

/* ------------------------------------------------------------------ rota -- */
serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, erro: "Método não suportado." }, 405);
  try {
    const url = new URL(req.url);
    const token = url.searchParams.get("token") || "";
    if (!WEBHOOK_SECRET) return json({ ok: false, erro: "Webhook não configurado no servidor." }, 503);
    if (token !== WEBHOOK_SECRET) return json({ ok: false, erro: "Token inválido." }, 401);

    const supabase = clienteServico();
    const payload = await req.json().catch(() => null);
    const tokenAsaas = req.headers.get("asaas-access-token");
    if (tokenAsaas && tokenAsaas !== WEBHOOK_SECRET) {
      return json({ ok: false, erro: "Token do Asaas inválido." }, 401);
    }

    const ehAsaas = Boolean(tokenAsaas) || Boolean((payload as any)?.event?.startsWith?.("PAYMENT_"));
    if (ehAsaas) return await processarAsaas(supabase, payload);
    return await processarMercadoPago(supabase, req, payload);
  } catch (e) {
    console.error("pagamentos-webhook erro:", e);
    return json({ ok: false, erro: "Erro interno no webhook de pagamentos." }, 500);
  }
});
