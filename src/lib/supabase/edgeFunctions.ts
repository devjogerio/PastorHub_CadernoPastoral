import { supabase, isSupabaseConfigured } from "../supabase";
import type { Sermon } from "../../types";

/** Extrai a mensagem de erro devolvida pela Edge Function (quando disponível). */
export async function mensagemDeErro(error: unknown): Promise<string> {
  const fallback = error instanceof Error ? error.message : String(error);
  const contexto = (error as { context?: { response?: Response } })?.context;
  const resp = contexto?.response;
  if (resp && typeof resp.json === "function") {
    try {
      const corpo = (await resp.json()) as { error?: string };
      if (corpo?.error) return corpo.error;
    } catch /* corpo não é JSON */ {}
  }
  return fallback;
}

/**
 * Invoca a Edge Function `generate-sermon` para gerar um sermão via IA.
 * A função exige autenticação (Supabase Auth) e aplica fair-use por plano;
 * o sermão retornado ainda NÃO está salvo — quem persiste é o chamador.
 */
export async function generateSermonWithAI(params: {
  titulo?: string;
  texto_biblico: string;
  tema: string;
  publico_alvo: string;
  tipo_sermao: string;
  tom?: string;
  observacoes?: string;
}): Promise<Sermon> {
  if (!isSupabaseConfigured()) throw new Error("Supabase não configurado");

  const { data, error } = await supabase.functions.invoke("generate-sermon", {
    body: params,
  });

  if (error) throw new Error(await mensagemDeErro(error));
  if (!data?.sermon) throw new Error("Resposta inesperada da geração de sermão.");
  return data.sermon as Sermon;
}
