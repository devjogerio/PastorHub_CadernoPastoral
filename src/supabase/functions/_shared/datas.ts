// Datas no fuso de São Paulo, sem dependências externas.
// Compartilhado por Edge Functions (Deno) e testável no Vitest/Node.

/** Janela do dia (00:00 → 24:00) no fuso de São Paulo, em ISO/UTC. */
export function diaEmSaoPaulo(agora: Date = new Date()): { dia: string; inicio: string; fim: string } {
  const dia = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(agora);
  const inicio = new Date(`${dia}T00:00:00-03:00`);
  const fim = new Date(inicio.getTime() + 24 * 60 * 60 * 1000);
  return { dia, inicio: inicio.toISOString(), fim: fim.toISOString() };
}

export function horaEmSaoPaulo(data: string | Date): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit",
    }).format(new Date(data));
  } catch { return ""; }
}
