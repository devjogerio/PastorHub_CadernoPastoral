import { supabase, isSupabaseConfigured } from "../supabase";
import { mensagemDeErro } from "./edgeFunctions";

export interface WhatsAppResposta {
  ok: boolean;
  erro?: string;
  duplicado?: boolean;
  status?: string;
  [chave: string]: unknown;
}

async function chamarWhatsApp<T extends WhatsAppResposta>(corpo: Record<string, unknown>): Promise<T> {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.");
  }
  const { data, error } = await supabase.functions.invoke("whatsapp", { body: corpo });
  if (error) throw new Error(await mensagemDeErro(error));
  if (!data || data.ok === false) {
    throw new Error(data?.erro || "Falha na integração de WhatsApp.");
  }
  return data as T;
}

/** Status da sessão WPPConnect (pode vir como não configurado, sem erro). */
export function whatsappStatus() {
  return chamarWhatsApp<WhatsAppResposta & { configurado?: boolean; conectado?: boolean; sessao?: string }>({
    acao: "status",
  });
}

/** Envia uma mensagem avulsa; o servidor aplica fila, opt-out e idempotência. */
export function enviarWhatsApp(params: {
  telefone: string;
  mensagem: string;
  atendimentoId?: string;
  template?: string;
  idempotencyKey?: string;
}) {
  return chamarWhatsApp<WhatsAppResposta>({ acao: "enviar", ...params });
}

/** Lembrete pronto para um atendimento do dia. */
export function enviarLembreteWhatsApp(params: {
  telefone: string;
  nome: string;
  hora?: string;
  atendimentoId?: string;
  idempotencyKey?: string;
}) {
  const quando = params.hora ? ` (${params.hora})` : "";
  return enviarWhatsApp({
    telefone: params.telefone,
    mensagem: `Olá, ${params.nome}! Lembrete do seu atendimento pastoral${quando}. Responda 1 para confirmar. Deus abençoe!`,
    atendimentoId: params.atendimentoId,
    template: "lembrete",
    idempotencyKey: params.idempotencyKey,
  });
}

/** Enfileira os lembretes de hoje para o tenant logado. */
export function agendarLembretesDoDia() {
  return chamarWhatsApp<WhatsAppResposta & { enfileirados?: number; enviados?: number }>({
    acao: "agendar-hoje",
  });
}
