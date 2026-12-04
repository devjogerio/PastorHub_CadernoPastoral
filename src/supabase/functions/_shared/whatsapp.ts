// Helpers puros compartilhados pelas Edge Functions de WhatsApp.
// Sem APIs do Deno aqui para permitir testes com Vitest/Node.

export const CONFIRMAR = new Set([
  "1", "sim", "s", "confirmo", "confirmar", "confirmado", "ok", "vou", "estarei",
]);

export const OPTOUT = new Set([
  "sair", "parar", "cancelar", "descadastrar", "remover", "nao quero", "não quero",
]);

/** Normaliza para o formato do WhatsApp: 55 + DDD + número (12 ou 13 dígitos). */
export function normalizarTelefone(valor: unknown): string | null {
  let digitos = String(valor || "").replace(/\D/g, "");
  digitos = digitos.replace(/^0+/, "");
  if (digitos.length === 10 || digitos.length === 11) digitos = "55" + digitos;
  if (digitos.length < 12 || digitos.length > 13) return null;
  if (!digitos.startsWith("55")) return null;
  return digitos;
}

/** "5511...@c.us" → "5511..." */
export function telefoneDe(valor: unknown): string {
  return String(valor || "").split("@")[0].replace(/\D/g, "");
}

/** Minúsculas, sem acentos e sem pontuação final — para casar "Sim!" com "sim". */
export function textoLimpo(valor: unknown): string {
  return String(valor || "")
    .trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[.!?]+$/g, "");
}

export function ehConfirmacao(texto: unknown): boolean {
  return CONFIRMAR.has(textoLimpo(texto));
}

export function ehOptout(texto: unknown): boolean {
  return OPTOUT.has(textoLimpo(texto));
}

/** IDs do WPPConnect chegam como string ou objeto `{_serialized}`. */
export function idSerializado(valor: any): string {
  if (!valor) return "";
  if (typeof valor === "string") return valor;
  return String(valor._serialized || valor.id || "");
}

/** Extrai o id de uma resposta de `send-message` em suas várias formas. */
export function idDaMensagem(corpo: any): string | null {
  const candidatos = [
    corpo?.id,
    corpo?.messageId,
    corpo?.response?.[0]?.id,
    corpo?.response?.[0]?.key?.id,
    corpo?.response?.id,
    corpo?.key?.id,
  ];
  for (const bruto of candidatos) {
    if (!bruto) continue;
    if (typeof bruto === "string") return bruto;
    const serializado = bruto._serialized || bruto.id;
    if (serializado) return String(serializado);
  }
  return null;
}

/** ACK do WhatsApp: 1 enviado, 2 entregue, 3 lido. Outros valores são ignorados. */
export function statusDeAck(ack: unknown): "enviado" | "entregue" | "lido" | null {
  const valor = Number(ack);
  if (valor >= 3) return "lido";
  if (valor === 2) return "entregue";
  if (valor === 1) return "enviado";
  return null;
}

/** Backoff: 1ª falha +5 min, 2ª +15 min, 3ª falha definitiva. */
export function atrasoRetentativa(tentativas: number): number {
  return [5, 15][Math.max(0, tentativas - 1)] || 15;
}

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

export function mensagemLembrete(nome: string, dataAtendimento: string | Date): string {
  return `Olá, ${nome}! Lembrete do seu atendimento pastoral hoje às ` +
    `${horaEmSaoPaulo(dataAtendimento)}. Responda 1 para confirmar. Deus abençoe!`;
}
