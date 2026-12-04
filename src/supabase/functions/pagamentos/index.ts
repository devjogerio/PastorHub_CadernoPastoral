// =============================================================================
// SUPABASE EDGE FUNCTION — pagamentos
// -----------------------------------------------------------------------------
// Assinaturas reais com Asaas e Mercado Pago (Pix + cartão, BRL).
//
// Ações (body.acao):
//   status     · cobranças · assinar · cancelar   (usuário autenticado)
//   ciclo      · recorrência + bloqueio           (exclusivo do agendador)
//   relatorio  · MRR/inadimplência para o admin
//
// Segurança: preços, status e credenciais são server-authoritative. O cliente
// nunca vê a chave do gateway — recebe apenas checkout URL ou Pix copia e cola.
//
// Secrets:
//   ASAAS_API_KEY=...           (produção)
//   ASAAS_API_KEY_SANDBOX=...   (opcional; ativa sandbox com ASAAS_ENV=sandbox)
//   ASAAS_ENV=sandbox
//   MERCADOPAGO_ACCESS_TOKEN=...
//   ALLOWED_ORIGIN=https://...
//
// Deploy: supabase functions deploy pagamentos
// =============================================================================
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  TOLERANCIA_PADRAO_DIAS,
  baseAsaas,
  billingTypeAsaas,
  dataVencimento,
  deveBloquear,
  gatewayValido,
  mrrBRL,
  normalizarCiclo,
  normalizarPlano,
  precoBRL,
  proximaCobranca,
  type Ciclo,
  type Gateway,
} from "../_shared/pagamentos.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const ASAAS_KEY = Deno.env.get("ASAAS_API_KEY") || "";
const ASAAS_KEY_SANDBOX = Deno.env.get("ASAAS_API_KEY_SANDBOX") || "";
const ASAAS_SANDBOX = (Deno.env.get("ASAAS_ENV") || "").toLowerCase() === "sandbox";
const MP_TOKEN = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN") || "";
const TOKEN_ASAAS = ASAAS_SANDBOX ? ASAAS_KEY_SANDBOX || ASAAS_KEY : ASAAS_KEY;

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

/* ------------------------------------------------------------ auth ------- */
async function autenticar(req: Request) {
  const authHeader = req.headers.get("Authorization") || "";
  const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (SERVICE_KEY && bearer === SERVICE_KEY) {
    return { system: true as const, userId: null, supabase: null, admin: false };
  }
  if (!bearer) return null;
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  const { data: perfil } = await supabase.from("profiles")
    .select("papel, role").eq("id", user.id).maybeSingle();
  const admin = perfil?.papel === "admin" || perfil?.role === "admin";
  return { system: false as const, userId: user.id, supabase, admin };
}

function clienteServico() {
  if (!SERVICE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY ausente no servidor.");
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
}

/* --------------------------------------------------------- gateways ------ */
function cfgGateways() {
  return { asaas: Boolean(TOKEN_ASAAS), mercadopago: Boolean(MP_TOKEN) };
}

async function httpAsaas(caminho: string, init: { method?: string; body?: unknown } = {}) {
  const r = await fetch(`${baseAsaas(ASAAS_SANDBOX)}${caminho}`, {
    method: init.method || "GET",
    headers: { "Content-Type": "application/json", access_token: TOKEN_ASAAS },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(30_000),
  });
  const texto = await r.text();
  let corpo: any;
  try { corpo = JSON.parse(texto); } catch { corpo = texto; }
  if (!r.ok) {
    const detalhe = corpo?.errors ? JSON.stringify(corpo.errors) : `HTTP ${r.status}`;
    throw new Error(`Asaas recusou a operação: ${detalhe}`);
  }
  return corpo;
}

async function httpMP(caminho: string, init: { method?: string; body?: unknown } = {}) {
  const r = await fetch(`https://api.mercadopago.com${caminho}`, {
    method: init.method || "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${MP_TOKEN}`,
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(30_000),
  });
  const texto = await r.text();
  let corpo: any;
  try { corpo = JSON.parse(texto); } catch { corpo = texto; }
  if (!r.ok) {
    const detalhe = corpo?.message || `HTTP ${r.status}`;
    throw new Error(`Mercado Pago recusou a operação: ${detalhe}`);
  }
  return corpo;
}

/* ------------------------------------------------------ criação cobrança -- */
interface CobrancaCriada {
  checkoutUrl: string | null;
  pixCopiaCola: string | null;
  pixQrBase64: string | null;
  gatewayCobrancaId: string;
  customerId: string | null;
  subscriptionId: string | null;
}

async function criarCobrancaAsaas(params: {
  assinaturaId: string;
  plano: string;
  ciclo: Ciclo;
  metodo: string;
  customerId?: string | null;
  documento?: string;
  nome?: string;
  email?: string;
}): Promise<CobrancaCriada> {
  const { assinaturaId, plano, ciclo, metodo } = params;
  const valor = precoBRL(plano, ciclo);
  if (valor === null) throw new Error("Plano sem preço configurado no servidor.");

  // Asaas exige um cliente; buscamos o id salvo ou o e-mail antes de criar.
  let customerId = params.customerId || null;
  if (!customerId && params.email) {
    const busca = await httpAsaas(`/customers?email=${encodeURIComponent(params.email)}`);
    const encontrado = Array.isArray(busca?.data) ? busca.data[0] : null;
    if (encontrado) customerId = String(encontrado.id);
  }
  if (!customerId) {
    const criado = await httpAsaas("/customers", {
      method: "POST",
      body: {
        name: params.nome || "Pastor PastorHub",
        email: params.email,
        cpfCnpj: params.documento,
        externalReference: assinaturaId,
      },
    });
    customerId = String(criado.id);
  }

  const pagamento = await httpAsaas("/payments", {
    method: "POST",
    body: {
      customer: customerId,
      billingType: billingTypeAsaas(metodo),
      value: valor,
      dueDate: dataVencimento(),
      description: `PastorHub ${plano} ${ciclo}`,
      externalReference: assinaturaId,
    },
  });

  return {
    checkoutUrl: String(pagamento.invoiceUrl || pagamento.bankSlipUrl || "") || null,
    pixCopiaCola: String(pagamento.pixQrCode?.payload || "") || null,
    pixQrBase64: String(pagamento.pixQrCode?.encodedImage || "") || null,
    gatewayCobrancaId: String(pagamento.id),
    customerId,
    subscriptionId: null,
  };
}

async function criarCobrancaMercadoPago(params: {
  assinaturaId: string;
  plano: string;
  ciclo: Ciclo;
  metodo: string;
  email: string;
  nome: string;
  origin: string;
}): Promise<CobrancaCriada> {
  const { assinaturaId, plano, ciclo, metodo, email, nome, origin } = params;
  const valor = precoBRL(plano, ciclo);
  if (valor === null) throw new Error("Plano sem preço configurado no servidor.");

  // Cartão/recorrência: assinatura MP (preapproval) com página própria de checkout.
  if (billingTypeAsaas(metodo) === "CREDIT_CARD") {
    const preapproval = await httpMP("/preapproval", {
      method: "POST",
      body: {
        reason: `PastorHub ${plano} (${ciclo})`,
        external_reference: assinaturaId,
        payer_email: email,
        back_url: origin || "https://pastorhub.app",
        auto_recurring: {
          frequency: 1,
          frequency_type: ciclo === "anual" ? "years" : "months",
          transaction_amount: valor,
          currency_id: "BRL",
        },
      },
    });
    return {
      checkoutUrl: String(preapproval.init_point || preapproval.sandbox_init_point || "") || null,
      pixCopiaCola: null,
      pixQrBase64: null,
      gatewayCobrancaId: String(preapproval.id),
      customerId: String(preapproval.payer_id || "") || null,
      subscriptionId: String(preapproval.id),
    };
  }

  // Pix à vista: o ciclo seguinte é gerado pelo agendador (ação `ciclo`).
  const pagamento = await httpMP("/v1/payments", {
    method: "POST",
    body: {
      transaction_amount: valor,
      description: `PastorHub ${plano} ${ciclo}`,
      payment_method_id: "pix",
      external_reference: assinaturaId,
      payer: { email, first_name: nome?.split(" ")[0] || "Pastor" },
    },
  });
  const pix = pagamento?.point_of_interaction?.transaction_data || {};
  return {
    checkoutUrl: String(pix.ticket_url || "") || null,
    pixCopiaCola: String(pix.qr_code || "") || null,
    pixQrBase64: String(pix.qr_code_base64 || "") || null,
    gatewayCobrancaId: String(pagamento.id),
    customerId: String(pagamento.payer?.id || "") || null,
    subscriptionId: null,
  };
}

/* ------------------------------------------------------------- ações ----- */
interface CorpoPagamentos {
  acao?: string;
  plano?: string;
  ciclo?: string;
  gateway?: string;
  metodo?: string;
  documento?: string;
  nome?: string;
  email?: string;
  id?: string;
}

async function acaoStatus(resp: Responder, auth: any): Promise<Response> {
  const cfg = cfgGateways();
  const [{ data: assinatura }, { data: cobrancas }] = await Promise.all([
    auth.supabase.from("assinaturas").select("*").eq("user_id", auth.userId).maybeSingle(),
    auth.supabase.from("pagamentos_cobrancas")
      .select("id, gateway, descricao, valor, status, checkout_url, pix_copia_cola, vencimento, pago_em, criado_em")
      .eq("user_id", auth.userId).order("criado_em", { ascending: false }).limit(10),
  ]);
  return resp({
    ok: true,
    gateways: cfg,
    sandbox: ASAAS_SANDBOX,
    assinatura: assinatura || null,
    cobrancas: cobrancas || [],
    tabela: {
      premium: { mensal: precoBRL("premium", "mensal"), anual: precoBRL("premium", "anual") },
      igreja: { mensal: precoBRL("igreja", "mensal"), anual: precoBRL("igreja", "anual") },
    },
  });
}

async function acaoAssinar(resp: Responder, auth: any, body: CorpoPagamentos): Promise<Response> {
  const cfg = cfgGateways();
  const gateway = gatewayValido(body.gateway, cfg);
  if (!gateway) {
    return resp({
      ok: false,
      erro: "Gateway indisponível. Configure ASAAS_API_KEY ou MERCADOPAGO_ACCESS_TOKEN no servidor.",
      gateways: cfg,
    }, 503);
  }

  const plano = normalizarPlano(body.plano);
  const ciclo = normalizarCiclo(body.ciclo);
  const valor = precoBRL(plano, ciclo);
  if (!plano || valor === null) return resp({ ok: false, erro: "Plano inválido ou gratuito." }, 400);

  const email = String(body.email || "").trim().slice(0, 160);
  const nome = String(body.nome || "").trim().slice(0, 120);
  const documento = String(body.documento || "").replace(/\D/g, "");
  if (!email) return resp({ ok: false, erro: "Informe o e-mail da conta para a cobrança." }, 400);
  if (gateway === "asaas" && documento.length < 11) {
    return resp({ ok: false, erro: "Informe CPF ou CNPJ para cobrança via Asaas." }, 400);
  }

  // Assinatura única por usuário (índice) — reusa ou reseta a existente.
  const { data: existente } = await auth.supabase.from("assinaturas")
    .select("id").eq("user_id", auth.userId).maybeSingle();
  const dados = {
    user_id: auth.userId,
    plano,
    ciclo,
    valor,
    gateway,
    status: "pendente",
    dias_tolerancia: TOLERANCIA_PADRAO_DIAS,
    bloqueado_em: null,
    regularizado_em: null,
    proxima_cobranca_em: proximaCobranca(ciclo),
    atualizado_em: new Date().toISOString(),
  };
  const { data: assinatura, error: erroSalvar } = existente
    ? await auth.supabase.from("assinaturas").update(dados).eq("id", existente.id).select("*").single()
    : await auth.supabase.from("assinaturas").insert(dados).select("*").single();
  if (erroSalvar) return resp({ ok: false, erro: "Não foi possível registrar a assinatura." }, 500);

  const origem = req.headers.get("origin") || "https://pastorhub.app";
  try {
    const criada = gateway === "asaas"
      ? await criarCobrancaAsaas({
        assinaturaId: assinatura.id, plano, ciclo,
        metodo: String(body.metodo || "pix"), documento,
        nome, email,
        customerId: assinatura.gateway_customer_id,
      })
      : await criarCobrancaMercadoPago({
        assinaturaId: assinatura.id, plano, ciclo,
        metodo: String(body.metodo || "pix"), email, nome, origin: origem,
      });

    const atualizacao = {
      gateway_customer_id: criada.customerId,
      gateway_assinatura_id: criada.subscriptionId,
      atualizado_em: new Date().toISOString(),
    };
    const { data: assinaturaFinal, error: erroFinal } = await auth.supabase
      .from("assinaturas").update(atualizacao).eq("id", assinatura.id).select("*").single();
    if (erroFinal) throw new Error(erroFinal.message);

    const { data: cobranca, error } = await auth.supabase.from("pagamentos_cobrancas").insert({
      assinatura_id: assinatura.id,
      user_id: auth.userId,
      gateway,
      gateway_cobranca_id: criada.gatewayCobrancaId,
      descricao: `PastorHub ${plano} ${ciclo}`,
      valor,
      status: "pendente",
      checkout_url: criada.checkoutUrl,
      pix_copia_cola: criada.pixCopiaCola,
      vencimento: dataVencimento(),
    }).select("*").single();
    if (error) throw new Error(error.message);

    return resp({
      ok: true,
      assinatura: assinaturaFinal,
      cobranca,
      checkoutUrl: criada.checkoutUrl,
      pixCopiaCola: criada.pixCopiaCola,
      pixQrBase64: criada.pixQrBase64,
      sandbox: gateway === "asaas" && ASAAS_SANDBOX,
    });
  } catch (e) {
    console.error("pagamentos assinar:", e);
    return resp({ ok: false, erro: String((e as Error).message || e), assinatura }, 502);
  }
}

async function acaoCobrancas(resp: Responder, auth: any): Promise<Response> {
  const { data, error } = await auth.supabase.from("pagamentos_cobrancas")
    .select("*").eq("user_id", auth.userId)
    .order("criado_em", { ascending: false }).limit(30);
  if (error) return resp({ ok: false, erro: error.message }, 500);
  return resp({ ok: true, cobrancas: data || [] });
}

async function acaoCancelar(resp: Responder, auth: any, body: CorpoPagamentos): Promise<Response> {
  const { data: assinatura } = await auth.supabase.from("assinaturas")
    .select("*").eq("user_id", auth.userId).maybeSingle();
  if (!assinatura) return resp({ ok: false, erro: "Nenhuma assinatura ativa." }, 404);
  if (body.id && assinatura.id !== body.id) return resp({ ok: false, erro: "Assinatura não encontrada." }, 404);

  let gatewayOk = true;
  let erroGateway: string | null = null;
  try {
    if (assinatura.gateway === "mercadopago" && assinatura.gateway_assinatura_id) {
      await httpMP(`/preapproval/${assinatura.gateway_assinatura_id}`, {
        method: "PUT",
        body: { status: "cancelled" },
      });
    }
  } catch (e) {
    gatewayOk = false;
    erroGateway = String((e as Error).message || e);
  }

  const { error } = await auth.supabase.from("assinaturas").update({
    status: "cancelada",
    proxima_cobranca_em: null,
    atualizado_em: new Date().toISOString(),
  }).eq("id", assinatura.id);
  if (error) return resp({ ok: false, erro: error.message }, 500);
  return resp({ ok: true, gatewayOk, erroGateway });
}

/** Recorrência: gera a próxima cobrança e aplica bloqueio por inadimplência. */
async function processarCiclo(limite = 50): Promise<Record<string, number>> {
  const supabase = clienteServico();
  const agora = new Date();
  const cfg = cfgGateways();
  const resumo = { processadas: 0, criadas: 0, bloqueadas: 0, falhas: 0 };

  const { data: lista, error } = await supabase.from("assinaturas")
    .select("id, user_id, plano, ciclo, valor, gateway, status, dias_tolerancia, proxima_cobranca_em, gateway_customer_id, gateway_assinatura_id")
    .in("status", ["ativa", "atrasada"])
    .order("proxima_cobranca_em", { ascending: true })
    .limit(limite);
  if (error) throw new Error(error.message);

  for (const assinatura of lista || []) {
    resumo.processadas += 1;

    if (deveBloquear(assinatura.proxima_cobranca_em, assinatura.dias_tolerancia, agora)) {
      await supabase.from("assinaturas").update({
        status: "bloqueada",
        bloqueado_em: agora.toISOString(),
        atualizado_em: agora.toISOString(),
      }).eq("id", assinatura.id);
      resumo.bloqueadas += 1;
      continue;
    }
    if (new Date(String(assinatura.proxima_cobranca_em || 0)) > agora) continue;
    if (!cfg[assinatura.gateway as Gateway]) {
      await supabase.from("assinaturas").update({
        status: "atrasada",
        atualizado_em: agora.toISOString(),
      }).eq("id", assinatura.id);
      resumo.falhas += 1;
      continue;
    }

    const { data: perfil } = await supabase.from("profiles")
      .select("nome, email").eq("id", assinatura.user_id).maybeSingle();
    const email = String(perfil?.email || `pastor-${assinatura.user_id}@pastorhub.app`);
    const ciclo = normalizarCiclo(assinatura.ciclo);

    try {
      const criada = assinatura.gateway === "asaas"
        ? await criarCobrancaAsaas({
          assinaturaId: assinatura.id,
          plano: assinatura.plano,
          ciclo,
          metodo: "pix",
          customerId: assinatura.gateway_customer_id,
          email,
          nome: String(perfil?.nome || ""),
        })
        : await criarCobrancaMercadoPago({
          assinaturaId: assinatura.id,
          plano: assinatura.plano,
          ciclo,
          metodo: "pix",
          email,
          nome: String(perfil?.nome || ""),
          origin: "",
        });

      await supabase.from("pagamentos_cobrancas").insert({
        assinatura_id: assinatura.id,
        user_id: assinatura.user_id,
        gateway: assinatura.gateway,
        gateway_cobranca_id: criada.gatewayCobrancaId,
        descricao: `PastorHub ${assinatura.plano} ${assinatura.ciclo}`,
        valor: precoBRL(assinatura.plano, assinatura.ciclo),
        status: "pendente",
        checkout_url: criada.checkoutUrl,
        pix_copia_cola: criada.pixCopiaCola,
        vencimento: dataVencimento(agora),
      });
      await supabase.from("assinaturas").update({
        status: "ativa",
        proxima_cobranca_em: proximaCobranca(ciclo, agora),
        gateway_customer_id: criada.customerId || assinatura.gateway_customer_id,
        gateway_assinatura_id: criada.subscriptionId || assinatura.gateway_assinatura_id,
        atualizado_em: agora.toISOString(),
      }).eq("id", assinatura.id);
      resumo.criadas += 1;
    } catch (e) {
      console.error("pagamentos ciclo:", e);
      await supabase.from("assinaturas").update({
        status: "atrasada",
        atualizado_em: agora.toISOString(),
      }).eq("id", assinatura.id);
      resumo.falhas += 1;
    }
  }
  return resumo;
}

async function acaoRelatorio(resp: Responder, auth: any): Promise<Response> {
  if (!auth.admin) return resp({ ok: false, erro: "Apenas administradores." }, 403);
  const supabase = auth.supabase;
  const { data: assinaturas, error } = await supabase.from("assinaturas")
    .select("plano, ciclo, status, valor");
  if (error) return resp({ ok: false, erro: error.message }, 500);
  const lista = assinaturas || [];
  const porStatus: Record<string, number> = {};
  for (const item of lista) porStatus[item.status] = (porStatus[item.status] || 0) + 1;

  const { count: atrasadas } = await supabase.from("pagamentos_cobrancas")
    .select("id", { count: "exact", head: true }).eq("status", "atrasada");

  return resp({
    ok: true,
    total: lista.length,
    porStatus,
    mrr: mrrBRL(lista),
    inadimplentes: atrasadas || 0,
  });
}

/* --------------------------------------------------------------- rota ---- */
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cabecalhos(req) });
  try {
    const auth = await autenticar(req);
    if (!auth) return json(req, { ok: false, erro: "Não autorizado" }, 401);
    const body = (await req.json().catch(() => ({}))) as CorpoPagamentos;
    const acao = String(body.acao || "status");
    const resp: Responder = (corpo, status) => json(req, corpo, status);

    if (acao === "ciclo" || acao === "processar") {
      if (!auth.system) return json(req, { ok: false, erro: "Ação exclusiva do agendador." }, 403);
      return json(req, { ok: true, ...(await processarCiclo()) });
    }

    if (auth.system) return json(req, { ok: false, erro: "Ação exige usuário autenticado." }, 403);

    switch (acao) {
      case "status": return await acaoStatus(resp, auth);
      case "assinar": return await acaoAssinar(resp, auth, body);
      case "cobrancas": return await acaoCobrancas(resp, auth);
      case "cancelar": return await acaoCancelar(resp, auth, body);
      case "relatorio": return await acaoRelatorio(resp, auth);
      default: return json(req, { ok: false, erro: "Ação desconhecida." }, 400);
    }
  } catch (e) {
    console.error("pagamentos erro:", e);
    return json(req, { ok: false, erro: "Erro interno nos pagamentos." }, 500);
  }
});
