import { supabase, isSupabaseConfigured } from "../supabase";
import { mensagemDeErro } from "./edgeFunctions";

export interface AlertaAdmin {
  nivel: "ok" | "atencao" | "critico" | string;
  mensagem: string;
}

export interface MetricasAdmin {
  ok: boolean;
  usuarios: { total: number; novos30d: number };
  assinaturas: {
    total: number;
    porStatus: Record<string, number>;
    ativas: number;
    mrr: number;
    churn: number;
  };
  beta: { total: number; convidados: number };
  whatsapp: { enviados30d: number; falhas30d: number; confirmacoes: number };
  ia: {
    custo30d: number;
    chamadas30d: number;
    limite: number;
    alerta: AlertaAdmin;
  };
  alertas: AlertaAdmin[];
  [chave: string]: unknown;
}

export interface PontoConsumo {
  dia: string;
  chamadas: number;
  custo: number;
}

export interface ConsumoIA {
  ok: boolean;
  serie: PontoConsumo[];
  total: { custo: number; chamadas: number };
  [chave: string]: unknown;
}

async function chamarAdminRelatorios<T>(corpo: Record<string, unknown>): Promise<T> {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.");
  }
  const { data, error } = await supabase.functions.invoke("admin-relatorios", { body: corpo });
  if (error) throw new Error(await mensagemDeErro(error));
  if (!data || data.ok === false) {
    throw new Error(data?.erro || "Falha ao obter relatórios.");
  }
  return data as T;
}

/** Métricas da proposta: usuários, MRR, churn, beta, WhatsApp e custo de IA. */
export function metricasAdmin() {
  return chamarAdminRelatorios<MetricasAdmin>({ acao: "metricas" });
}

/** Série diária de consumo/custo de IA (padrão: últimos 7 dias). */
export function consumoIA(dias = 7) {
  return chamarAdminRelatorios<ConsumoIA>({ acao: "consumo-ia", dias });
}
