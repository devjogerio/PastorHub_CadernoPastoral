import { supabase, isSupabaseConfigured } from "../supabase";
import { mensagemDeErro } from "./edgeFunctions";

export type MeetRisco = "baixo" | "medio" | "alto" | "critico";
export type MeetFalante = "pastor" | "membro" | "indefinido";

export interface MeetTurno {
  falante: MeetFalante;
  texto: string;
}

export interface MeetRelatorio {
  resumo: string;
  sentimento: string;
  score: number;
  picos: string[];
  orientacoes: string[];
  encaminhamentos: string[];
  risco: MeetRisco;
  diarizacao_aproximada: boolean;
  turnos: MeetTurno[];
}

export interface MeetSessao {
  id: string;
  membro_nome: string;
  origem: "audio" | "texto";
  duracao_seg: number;
  transcricao?: string;
  resumo: string;
  sentimento: string;
  score: number;
  risco: MeetRisco;
  relatorio: MeetRelatorio;
  criado_em: string;
  expira_em: string;
  [chave: string]: unknown;
}

export interface MeetUso {
  plano: string;
  limite: number;
  usadas: number;
  restantes: number;
}

export interface MeetStatus extends MeetUso {
  ok: boolean;
  configurado: boolean;
  retencaoDias: number;
  limites?: Record<string, number>;
  [chave: string]: unknown;
}

export interface MeetResposta {
  ok: boolean;
  erro?: string;
  sessao?: MeetSessao;
  transcricao?: string;
  relatorio?: MeetRelatorio;
  sessoes?: MeetSessao[];
  uso?: MeetUso;
  [chave: string]: unknown;
}

async function chamarMeet<T extends MeetResposta>(corpo: Record<string, unknown>): Promise<T> {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.");
  }
  const { data, error } = await supabase.functions.invoke("meet-ai", { body: corpo });
  if (error) throw new Error(await mensagemDeErro(error));
  if (!data || data.ok === false) {
    throw new Error(data?.erro || "Falha na integração do Meet AI.");
  }
  return data as T;
}

/** Plano, fair-use do dia e se a IA está configurada no servidor. */
export function meetStatus() {
  return chamarMeet<MeetStatus>({ acao: "status" });
}

/** Transcreve o áudio e gera o relatório da sessão (Whisper + análise). */
export function processarMeet(params: {
  audioBase64: string;
  mimeType: string;
  duracaoSeg: number;
  consentimento: boolean;
  membroNome?: string;
  atendimentoId?: string;
  retencaoDias?: number;
}) {
  return chamarMeet<MeetResposta>({ acao: "processar", ...params });
}

/** Analisa uma transcrição já existente (sessão digitada ou revisada). */
export function analisarMeetTexto(params: {
  transcricao: string;
  consentimento: boolean;
  membroNome?: string;
  atendimentoId?: string;
  retencaoDias?: number;
}) {
  return chamarMeet<MeetResposta>({ acao: "analisar", ...params });
}

/** Histórico de sessões ainda dentro da retenção. */
export function listarMeetSessoes() {
  return chamarMeet<MeetResposta>({ acao: "listar" });
}

/** Sessão completa (transcrição + relatório). */
export function obterMeetSessao(id: string) {
  return chamarMeet<MeetResposta>({ acao: "obter", id });
}

/** Exclusão definitiva (LGPD) pelo próprio pastor. */
export function excluirMeetSessao(id: string) {
  return chamarMeet<MeetResposta>({ acao: "excluir", id });
}
