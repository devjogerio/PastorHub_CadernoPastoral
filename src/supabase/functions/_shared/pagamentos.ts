// Domínio de pagamentos (Asaas e Mercado Pago).
// Funções puras: sem Deno, sem Supabase — testáveis no Vitest/Node.
// Preços e status são server-authoritative; o cliente só recebe URLs/QR.

export type Plano = "premium" | "igreja";
export type Ciclo = "mensal" | "anual";
export type Gateway = "asaas" | "mercadopago";
export type StatusCobranca =
  | "pendente"
  | "paga"
  | "confirmada"
  | "atrasada"
  | "cancelada"
  | "reembolsada";
export type StatusAssinatura =
  | "pendente"
  | "ativa"
  | "atrasada"
  | "bloqueada"
  | "cancelada";

/** Tabela de preços autoritativa do servidor (igual a PLANOS_PADRAO do app). */
export const TABELA_PRECOS: Record<Plano, Record<Ciclo, number>> = {
  premium: { mensal: 49.9, anual: 598.8 },
  igreja: { mensal: 149.9, anual: 1499 },
};

export const TOLERANCIA_PADRAO_DIAS = 7;

/** Preço BRL do plano/ciclo; plano grátis ou desconhecido volta null. */
export function precoBRL(plano: unknown, ciclo: unknown): number | null {
  const p = normalizarPlano(plano);
  const c = normalizarCiclo(ciclo);
  if (!p) return null;
  return TABELA_PRECOS[p][c];
}

export function normalizarPlano(valor: unknown): Plano | null {
  const alvo = String(valor || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (alvo === "premium" || alvo === "pro") return "premium";
  if (alvo === "igreja" || alvo === "church") return "igreja";
  return null;
}

export function normalizarCiclo(valor: unknown): Ciclo {
  return String(valor || "").toLowerCase().includes("anual") ? "anual" : "mensal";
}

/* ------------------------------------------------------------- status ----- */
const ASAAS_STATUS: Record<string, StatusCobranca> = {
  pending: "pendente",
  awaiting_payment: "pendente",
  confirmed: "confirmada",
  received: "paga",
  received_in_cash: "paga",
  overdue: "atrasada",
  canceled: "cancelada",
  cancelled: "cancelada",
  refunded: "reembolsada",
};

const MP_STATUS: Record<string, StatusCobranca> = {
  approved: "paga",
  authorized: "pendente",
  pending: "pendente",
  in_process: "pendente",
  in_mediation: "pendente",
  rejected: "cancelada",
  cancelled: "cancelada",
  canceled: "cancelada",
  refunded: "reembolsada",
  charged_back: "reembolsada",
};

export function statusCobrancaDe(gateway: string, status: unknown): StatusCobranca {
  const chave = String(status || "").toLowerCase();
  if (gateway === "asaas") return ASAAS_STATUS[chave] || "pendente";
  return MP_STATUS[chave] || "pendente";
}

/** Status da assinatura derivado da última cobrança. */
export function statusAssinaturaDe(statusCobranca: StatusCobranca): StatusAssinatura {
  if (statusCobranca === "paga" || statusCobranca === "confirmada") return "ativa";
  if (statusCobranca === "atrasada") return "atrasada";
  if (statusCobranca === "reembolsada" || statusCobranca === "cancelada") return "cancelada";
  return "pendente";
}

/* --------------------------------------------------------------- datas ---- */
function diasNoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
}

/** Próximo vencimento: mensal mantém o dia (limitado ao mês), anual +365 dias. */
export function proximaCobranca(ciclo: Ciclo, base: Date = new Date()): string {
  if (ciclo === "anual") {
    const fim = new Date(base.getTime() + 365 * 86_400_000);
    return fim.toISOString();
  }
  const dia = base.getUTCDate();
  const mes = base.getUTCMonth();
  const ano = base.getUTCFullYear();
  const proximoMes = mes + 1;
  const anoDestino = ano + Math.floor(proximoMes / 12);
  const mesDestino = proximoMes % 12;
  const diaDestino = Math.min(dia, diasNoMes(anoDestino, mesDestino));
  return new Date(Date.UTC(anoDestino, mesDestino, diaDestino, base.getUTCHours(), base.getUTCMinutes())).toISOString();
}

export function dataVencimento(base: Date = new Date()): string {
  return base.toISOString().slice(0, 10);
}

/** Dias de atraso (0 quando em dia). */
export function diasAtraso(vencimentoEm: unknown, agora: Date = new Date()): number {
  const base = new Date(String(vencimentoEm || ""));
  if (Number.isNaN(base.getTime())) return 0;
  return Math.max(0, Math.floor((agora.getTime() - base.getTime()) / 86_400_000));
}

/** Bloqueio por inadimplência: atraso maior que a tolerância. */
export function deveBloquear(vencimentoEm: unknown, toleranciaDias: number, agora: Date = new Date()): boolean {
  return diasAtraso(vencimentoEm, agora) > Math.max(0, Number(toleranciaDias) || 0);
}

/* ---------------------------------------------------------------- MRR ----- */
/**
 * MRR em BRL: assinaturas ativas/atrasadas contam; anual entra rateada em 12.
 */
export function mrrBRL(assinaturas: Array<{ plano?: unknown; ciclo?: unknown; status?: unknown }>): number {
  let total = 0;
  for (const item of assinaturas || []) {
    const status = String(item.status || "");
    if (status !== "ativa" && status !== "atrasada") continue;
    const preco = precoBRL(item.plano, item.ciclo);
    if (preco === null) continue;
    total += item.ciclo === "anual" ? preco / 12 : preco;
  }
  return Number(total.toFixed(2));
}

/* --------------------------------------------------------------- Asaas ---- */
export interface EventoPagamento {
  eventoId: string;
  tipo: string;
  gateway: Gateway;
  cobrancaId: string;
  assinaturaId: string | null;
  externalReference: string | null;
  status: StatusCobranca | null;
  valor: number | null;
}

/** Normaliza o payload do webhook do Asaas (PAYMENT_*, PAYMENT_REFUND...). */
export function parseEventoAsaas(payload: unknown): EventoPagamento | null {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;
  const pagamento = (obj.payment && typeof obj.payment === "object" ? obj.payment : obj) as Record<string, unknown>;
  const id = String(pagamento.id || "");
  if (!id) return null;
  const tipo = String(obj.event || obj.eventType || "");
  const status = tipo.startsWith("PAYMENT_") || pagamento.status
    ? statusCobrancaDe("asaas", tipo === "PAYMENT_REFUND" ? "REFUNDED" : pagamento.status)
    : null;
  return {
    gateway: "asaas",
    eventoId: `${tipo || "PAYMENT_EVENT"}:${id}`,
    tipo: tipo || "PAYMENT_EVENT",
    cobrancaId: id,
    assinaturaId: String(pagamento.subscription || "") || null,
    externalReference: String(pagamento.externalReference || "") || null,
    status,
    valor: Number(pagamento.value) || null,
  };
}

/* ---------------------------------------------------------- Mercado Pago -- */
export interface NotificacaoMP {
  tipo: string;
  id: string;
  assinaturaId: string | null;
}

/** Lê notificações {action, data.id} (body) ou {topic, resource} (query). */
export function parseNotificacaoMP(payload: unknown): NotificacaoMP | null {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;
  const data = (obj.data && typeof obj.data === "object" ? obj.data : {}) as Record<string, unknown>;
  const id = String(data.id || obj.resource || obj.payment_id || data.payment_id || "");
  if (!id) return null;
  const tipo = String(obj.action || obj.topic || obj.type || "payment");
  return {
    tipo: tipo.replace(/\.(updated|created)$/, "") || "payment",
    id,
    assinaturaId: String(obj.preapproval_id || data.preapproval_id || "") || null,
  };
}

/** Monta o manifest do HMAC do Mercado Pago (ordem exata exige o ponto-final). */
export function manifestoAssinaturaMP(id: string, requestId: string, ts: string): string {
  return `id:${id || ""};request-id:${requestId || ""};ts:${ts || ""};`;
}

export function separarAssinaturaMP(xSignature: string): { ts: string; v1: string } | null {
  const partes = String(xSignature || "").split(",").map((p) => p.trim());
  let ts = "";
  let v1 = "";
  for (const parte of partes) {
    const [chave, ...resto] = parte.split("=");
    const valor = resto.join("=").trim();
    if (chave === "ts") ts = valor;
    if (chave === "v1") v1 = valor;
  }
  return ts && v1 ? { ts, v1 } : null;
}

/* -------------------------------------------------------------- gateway --- */
export interface ConfigGateway {
  asaas: boolean;
  mercadopago: boolean;
}

export function gatewaysDisponiveis(cfg: ConfigGateway): Gateway[] {
  const lista: Gateway[] = [];
  if (cfg.asaas) lista.push("asaas");
  if (cfg.mercadopago) lista.push("mercadopago");
  return lista;
}

export function gatewayValido(valor: unknown, cfg: ConfigGateway): Gateway | null {
  const alvo = String(valor || "").toLowerCase().trim();
  if (alvo === "asaas" && cfg.asaas) return "asaas";
  if ((alvo === "mercadopago" || alvo === "mercado pago" || alvo === "mp") && cfg.mercadopago) {
    return "mercadopago";
  }
  return null;
}

/** URL base da API do Asaas conforme ambiente. */
export function baseAsaas(sandbox: boolean): string {
  return sandbox ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3";
}

/**billingType do Asaas por gateway informado (Pix tem checkout no próprio link). */
export function billingTypeAsaas(metodo: unknown): string {
  const alvo = String(metodo || "").toLowerCase();
  if (alvo.includes("card") || alvo.includes("cartao") || alvo.includes("cartão")) return "CREDIT_CARD";
  if (alvo.includes("boleto")) return "BOLETO";
  return "PIX";
}
