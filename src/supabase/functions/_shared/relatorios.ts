// Domínio dos relatórios administrativos (métricas, custo de IA e alertas).
// Funções puras: sem Deno, sem Supabase — testáveis no Vitest/Node.

export type NivelAlerta = "ok" | "atencao" | "critico";

export interface AlertaCusto {
  nivel: NivelAlerta;
  mensagem: string;
}

/** Limite mensal de custo de IA usado nos alertas (BRL). */
export const LIMITE_CUSTO_IA_PADRAO = 200;

export function limiteCustoIA(envValor: unknown): number {
  const valor = Number(envValor);
  if (!Number.isFinite(valor) || valor <= 0) return LIMITE_CUSTO_IA_PADRAO;
  return valor;
}

/**
 * Alerta de custo de IA: "atenção" a partir de 70% do limite mensal,
 * "crítico" ao atingir o limite.
 */
export function alertaDeCusto(custoBRL: unknown, limiteBRL: unknown): AlertaCusto {
  const custo = Number(custoBRL) || 0;
  const limite = limiteCustoIA(limiteBRL);
  if (custo >= limite) {
    return {
      nivel: "critico",
      mensagem: `Custo de IA em ${custo.toFixed(2)} BRL atingiu o limite mensal de ${limite.toFixed(2)} BRL.`,
    };
  }
  if (custo >= limite * 0.7) {
    return {
      nivel: "atencao",
      mensagem: `Custo de IA em ${custo.toFixed(2)} BRL é ${(custo / limite * 100).toFixed(0)}% do limite mensal (${limite.toFixed(2)} BRL).`,
    };
  }
  return { nivel: "ok", mensagem: "Custo de IA dentro do limite." };
}

/** Churn simples: canceladas / (ativas + canceladas), em %. */
export function churnPercent(canceladas: unknown, ativas: unknown): number {
  const c = Number(canceladas) || 0;
  const a = Number(ativas) || 0;
  const base = c + a;
  if (base <= 0) return 0;
  return Number(((c / base) * 100).toFixed(1));
}

/** Últimos N dias (formato YYYY-MM-DD, fuso de São Paulo) — mais novo por último. */
export function ultimosDias(quantidade: number, agora: Date = new Date()): string[] {
  const total = Math.max(1, Math.min(365, Math.round(Number(quantidade) || 1)));
  const dias: string[] = [];
  for (let i = total - 1; i >= 0; i -= 1) {
    const data = new Date(agora.getTime() - i * 86_400_000);
    dias.push(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric", month: "2-digit", day: "2-digit",
      }).format(data),
    );
  }
  return dias;
}

export interface LinhaConsumo {
  dia: string;
  chamadas?: number | null;
  tokens_in?: number | null;
  tokens_out?: number | null;
  custo_brl?: number | string | null;
}

export interface PontoSerie {
  dia: string;
  chamadas: number;
  custo: number;
}

/** Normaliza as linhas de `ia_consumo` numa série contínua dos últimos N dias. */
export function serieDeConsumo(linhas: LinhaConsumo[], quantidade = 7, agora: Date = new Date()): PontoSerie[] {
  const mapa = new Map<string, PontoSerie>();
  for (const linha of linhas || []) {
    if (!linha?.dia) continue;
    const anterior = mapa.get(linha.dia);
    mapa.set(linha.dia, {
      dia: linha.dia,
      chamadas: (anterior?.chamadas || 0) + (Number(linha.chamadas) || 0),
      custo: Number((((anterior?.custo || 0) + (Number(linha.custo_brl) || 0))).toFixed(4)),
    });
  }
  return ultimosDias(quantidade, agora).map((dia) => ({
    dia,
    chamadas: mapa.get(dia)?.chamadas || 0,
    custo: mapa.get(dia)?.custo || 0,
  }));
}

export function somaConsumo(linhas: LinhaConsumo[]): { custo: number; chamadas: number } {
  let custo = 0;
  let chamadas = 0;
  for (const linha of linhas || []) {
    custo += Number(linha?.custo_brl) || 0;
    chamadas += Number(linha?.chamadas) || 0;
  }
  return { custo: Number(custo.toFixed(4)), chamadas };
}
