import { supabase, isSupabaseConfigured } from "../supabase";
import { mensagemDeErro } from "./edgeFunctions";

export type GatewayPagamento = "asaas" | "mercadopago";

export interface AssinaturaInfo {
  id: string;
  plano: "offline" | "premium" | "igreja";
  ciclo: "mensal" | "anual";
  valor: number;
  gateway: string;
  status: "pendente" | "ativa" | "atrasada" | "bloqueada" | "cancelada";
  proxima_cobranca_em: string | null;
  bloqueado_em: string | null;
  [chave: string]: unknown;
}

export interface CobrancaInfo {
  id: string;
  gateway: string;
  descricao: string | null;
  valor: number;
  status: string;
  checkout_url: string | null;
  pix_copia_cola: string | null;
  vencimento: string | null;
  pago_em: string | null;
  criado_em: string;
  [chave: string]: unknown;
}

export interface PagamentosStatus {
  ok: boolean;
  gateways: { asaas: boolean; mercadopago: boolean };
  sandbox: boolean;
  assinatura: AssinaturaInfo | null;
  cobrancas: CobrancaInfo[];
  tabela: Record<string, { mensal: number | null; anual: number | null }>;
  [chave: string]: unknown;
}

export interface RespostaAssinar {
  ok: boolean;
  assinatura: AssinaturaInfo;
  cobranca: CobrancaInfo;
  checkoutUrl: string | null;
  pixCopiaCola: string | null;
  pixQrBase64: string | null;
  sandbox: boolean;
  [chave: string]: unknown;
}

async function chamarPagamentos<T extends { ok: boolean; erro?: string }>(
  corpo: Record<string, unknown>,
): Promise<T> {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.");
  }
  const { data, error } = await supabase.functions.invoke("pagamentos", { body: corpo });
  if (error) throw new Error(await mensagemDeErro(error));
  if (!data || data.ok === false) {
    throw new Error(data?.erro || "Falha na integração de pagamentos.");
  }
  return data as T;
}

/** Gateways disponíveis, assinatura do usuário e cobranças recentes. */
export function pagamentosStatus() {
  return chamarPagamentos<PagamentosStatus>({ acao: "status" });
}

/** Cria a assinatura e a primeira cobrança no gateway escolhido. */
export function assinarPlano(params: {
  plano: "premium" | "igreja";
  ciclo: "mensal" | "anual";
  gateway: GatewayPagamento;
  metodo?: "pix" | "cartao" | "boleto";
  email: string;
  nome?: string;
  /** CPF/CNPJ exigido pelo Asaas. */
  documento?: string;
}) {
  return chamarPagamentos<RespostaAssinar>({ acao: "assinar", ...params });
}

/** Histórico de cobranças do pastor. */
export function listarCobrancas() {
  return chamarPagamentos<{ ok: boolean; cobrancas: CobrancaInfo[] }>({ acao: "cobrancas" });
}

/** Cancela a assinatura local e, quando possível, no gateway. */
export function cancelarAssinatura() {
  return chamarPagamentos<{ ok: boolean; gatewayOk: boolean; erroGateway?: string }>({
    acao: "cancelar",
  });
}

/** Resumo financeiro (admin): MRR, status e inadimplentes. */
export function relatorioPagamentos() {
  return chamarPagamentos<{
    ok: boolean;
    total: number;
    mrr: number;
    inadimplentes: number;
    porStatus: Record<string, number>;
  }>({ acao: "relatorio" });
}
