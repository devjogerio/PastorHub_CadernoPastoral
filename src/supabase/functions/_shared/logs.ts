// Log estruturado das Edges (linha única em JSON) — fácil de filtrar no
// painel do Supabase e de indexar por qualquer serviço de observabilidade.

export type NivelLog = "info" | "aviso" | "erro";

export function logEvento(
  edge: string,
  acao: string,
  dados: Record<string, unknown> = {},
  nivel: NivelLog = "info",
): void {
  console.log(
    JSON.stringify({ ts: new Date().toISOString(), nivel, edge, acao, ...dados }),
  );
}

export function erroEvento(
  edge: string,
  acao: string,
  e: unknown,
  dados: Record<string, unknown> = {},
): void {
  logEvento(edge, acao, { ...dados, erro: String((e as Error)?.message || e) }, "erro");
}
