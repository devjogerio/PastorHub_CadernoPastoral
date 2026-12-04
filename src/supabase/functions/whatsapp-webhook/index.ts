// =============================================================================
// SUPABASE EDGE FUNCTION — whatsapp-webhook
// -----------------------------------------------------------------------------
// Recebe eventos do WPPConnect Server (onack / onmessage) autenticados por
// token na query string. NUNCA é chamada pelo navegador.
//
//   <SUPABASE_URL>/functions/v1/whatsapp-webhook?token=<WPP_WEBHOOK_SECRET>
//
// - onack:     atualiza status/entregue/lido em whatsapp_envios (sem regredir)
// - onmessage: "1"/"sim"/"confirmo" confirma o atendimento mais recente;
//              "sair"/"parar" grava opt-out e cancela a fila daquele telefone.
//
// Deploy: supabase functions deploy whatsapp-webhook --no-verify-jwt
// =============================================================================
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  ehConfirmacao, ehOptout, idSerializado, statusDeAck, telefoneDe, textoLimpo,
} from "../_shared/whatsapp.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const WEBHOOK_SECRET = Deno.env.get("WPP_WEBHOOK_SECRET") || "";

const RANK: Record<string, number> = {
  fila: 0, enviando: 1, enviado: 2, entregue: 3, lido: 4, falhou: -1, cancelado: -1,
};

function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function tokenValido(req: Request): boolean {
  if (!WEBHOOK_SECRET) return false;
  const recebido = new URL(req.url).searchParams.get("token") || "";
  if (recebido.length !== WEBHOOK_SECRET.length) return false;
  let diferenca = 0;
  for (let i = 0; i < recebido.length; i++) {
    diferenca |= recebido.charCodeAt(i) ^ WEBHOOK_SECRET.charCodeAt(i);
  }
  return diferenca === 0;
}

function cliente() {
  if (!SERVICE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY ausente.");
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
}

/* ---------------------------------------------------------------- ack ---- */
async function processarAck(supabase: any, dados: any): Promise<void> {
  const mensagemId = idSerializado(dados?.id ?? dados?.messageId);
  if (!mensagemId) return;
  const novo = statusDeAck(dados?.ack);
  if (!novo) return;

  const { data: atual } = await supabase.from("whatsapp_envios")
    .select("id, status").eq("wpp_message_id", mensagemId).maybeSingle();
  if (!atual) return;
  if ((RANK[atual.status] ?? -1) >= (RANK[novo] ?? -1)) return;

  const agora = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status: novo, ack: Number(dados?.ack) || null, atualizado_em: agora,
  };
  if (novo === "enviado") patch.enviado_em = agora;
  if (novo === "entregue") patch.entregue_em = agora;
  if (novo === "lido") { patch.entregue_em = agora; patch.lido_em = agora; }
  await supabase.from("whatsapp_envios").update(patch).eq("id", atual.id);
}

/* ------------------------------------------------------------ mensagem --- */
async function processarMensagem(supabase: any, dados: any): Promise<void> {
  if (dados?.fromMe) return;
  const origem = String(dados?.from || dados?.chatId || "");
  if (!origem || origem.endsWith("@g.us") || dados?.isGroupMsg) return;

  const telefone = telefoneDe(origem);
  if (!telefone) return;

  const desde = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString();
  const { data: envios } = await supabase.from("whatsapp_envios")
    .select("id, user_id, atendimento_id")
    .eq("telefone", telefone)
    .gte("criado_em", desde)
    .order("criado_em", { ascending: false })
    .limit(5);
  const referencia = envios?.[0];
  if (!referencia) return;

  const texto = textoLimpo(dados?.body ?? dados?.content ?? "");
  if (!texto) return;

  if (ehOptout(texto)) {
    await supabase.from("whatsapp_optout").upsert({
      user_id: referencia.user_id,
      telefone,
      motivo: "Respondeu opt-out no WhatsApp",
    }, { onConflict: "user_id,telefone" });
    await supabase.from("whatsapp_envios").update({
      status: "cancelado", erro: "Telefone pediu opt-out.",
      atualizado_em: new Date().toISOString(),
    }).eq("user_id", referencia.user_id).eq("telefone", telefone).eq("status", "fila");
    return;
  }

  if (!ehConfirmacao(texto) || !referencia.atendimento_id) return;
  const agora = new Date().toISOString();
  await supabase.from("atendimentos").update({ confirmado_em: agora })
    .eq("id", referencia.atendimento_id)
    .eq("user_id", referencia.user_id)
    .is("confirmado_em", null);
}

/* --------------------------------------------------------------- rota ---- */
serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, erro: "Use POST." }, 405);
  if (!tokenValido(req)) return json({ ok: false, erro: "Token inválido." }, 401);

  try {
    const dados = await req.json().catch(() => null);
    if (!dados || typeof dados !== "object") return json({ ok: false, erro: "Corpo inválido." }, 400);

    const supabase = cliente();
    const evento = String((dados as any).event || "");
    if (evento === "onack") await processarAck(supabase, dados);
    else if (evento === "onmessage") await processarMensagem(supabase, dados);

    return json({ ok: true, evento });
  } catch (e) {
    console.error("whatsapp-webhook erro:", e);
    return json({ ok: false, erro: "Erro interno no webhook." }, 500);
  }
});
