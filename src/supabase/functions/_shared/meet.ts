// Domínio do Meet AI (aconselhamento com transcrição + análise).
// Funções puras: sem Deno, sem Supabase — testáveis no Vitest/Node.

export type Risco = "baixo" | "medio" | "alto" | "critico";
export type Falante = "pastor" | "membro" | "indefinido";

export interface TurnoMeet {
  falante: Falante;
  texto: string;
}

export interface RelatorioMeet {
  resumo: string;
  sentimento: string;
  score: number;
  picos: string[];
  orientacoes: string[];
  encaminhamentos: string[];
  risco: Risco;
  turnos?: TurnoMeet[];
  diarizacao_aproximada: boolean;
}

/** Fair-use diário de sessões do Meet AI por plano. */
export const LIMITES_MEET: Record<string, number> = { offline: 0, premium: 2, igreja: 5 };
export const LIMITE_MEET_PADRAO = 0;

/** Limites de segurança do áudio aceito pela Edge. */
export const MAX_DURACAO_SEG = 900; // 15 min
export const MIN_DURACAO_SEG = 5;
export const MAX_AUDIO_BASE64 = 14 * 1024 * 1024; // ~10,5 MB de áudio

export const SENTIMENTOS = ["Confiança", "Equilíbrio", "Ansiedade", "Sofrimento", "Indefinido"];
const RISCOS: Risco[] = ["baixo", "medio", "alto", "critico"];

/** Limite diário do plano; desconhecido cai no padrão (sem acesso). */
export function limiteDoPlano(plano: unknown): number {
  const chave = normalizarTexto(plano);
  return LIMITES_MEET[chave] ?? LIMITE_MEET_PADRAO;
}

export function mensagemLimite(plano: unknown): string {
  const limite = limiteDoPlano(plano);
  if (limite <= 0) {
    return "O Meet AI está disponível nos planos Premium e Igreja.";
  }
  return `Limite diário do Meet AI atingido (${limite} sessões). Tente novamente amanhã.`;
}

/** Valida a duração informada pelo cliente antes de aceitar o áudio. */
export function validarDuracao(segundos: unknown): string | null {
  const valor = Number(segundos);
  if (!Number.isFinite(valor) || valor < MIN_DURACAO_SEG) {
    return `Gravação muito curta (mínimo ${MIN_DURACAO_SEG} segundos).`;
  }
  if (valor > MAX_DURACAO_SEG) {
    return `Gravação acima do limite de ${Math.round(MAX_DURACAO_SEG / 60)} minutos.`;
  }
  return null;
}

/** Retenção em dias, limitada a 1–3650 (padrão 90). */
export function normalizarRetencao(dias: unknown): number {
  const valor = Number(dias);
  if (!Number.isFinite(valor)) return 90;
  return Math.max(1, Math.min(3650, Math.round(valor)));
}

export function normalizarTexto(valor: unknown): string {
  return String(valor || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim();
}

export function severidadeRisco(risco: Risco): number {
  return RISCOS.indexOf(risco);
}

function maiorRisco(a: Risco, b: Risco): Risco {
  return severidadeRisco(b) > severidadeRisco(a) ? b : a;
}

/* ------------------------------------------------------------------ risco -- */
const PALAVRAS_CRITICAS = [
  "suicid", "me matar", "tirar minha vida", "tirar a minha vida", "acabar com minha vida",
  "autoagress", "me cortar", "me machucar", "quero morrer", "queria morrer",
  "vontade de morrer", "pensando em morrer", "nao quero mais viver",
  "estupro", "abuso sexual", "violencia domestica", "me bater",
];
const PALAVRAS_ALTAS = [
  "desespero", "desesperad", "nao aguento mais", "sem saida", "culpa", "panico",
  "crise", "ameaca", "ameacad", "medo de morrer", "dor no peito", "insonia",
  "depress", "ansiedade forte",
];

/**
 * Leitura conservadora de risco por palavras-chave. Serve de piso de segurança
 * quando o modelo falha ou subestima; não substitui avaliação profissional.
 */
export function riscoPorTexto(texto: string): Risco {
  const alvo = normalizarTexto(texto);
  if (!alvo) return "baixo";
  if (PALAVRAS_CRITICAS.some((p) => alvo.includes(p))) return "critico";
  if (PALAVRAS_ALTAS.some((p) => alvo.includes(p))) return "alto";
  return "baixo";
}

/* -------------------------------------------------------------- relatório -- */
function listaDeTextos(valor: unknown, maximo: number, limite = 240): string[] {
  if (!Array.isArray(valor)) return [];
  const vistos = new Set<string>();
  const itens: string[] = [];
  for (const bruto of valor) {
    const texto = String(bruto || "").replace(/\s+/g, " ").trim().slice(0, limite);
    if (!texto || vistos.has(texto)) continue;
    vistos.add(texto);
    itens.push(texto);
    if (itens.length >= maximo) break;
  }
  return itens;
}

function normalizarRisco(valor: unknown): Risco {
  const alvo = normalizarTexto(valor);
  const mapa: Record<string, Risco> = {
    baixo: "baixo", medio: "medio", moderado: "medio", alto: "alto", critico: "critico",
  };
  return mapa[alvo] || "baixo";
}

function normalizarSentimento(valor: unknown): string {
  const alvo = normalizarTexto(valor);
  if (!alvo) return "Indefinido";
  const achado = SENTIMENTOS.find((s) => normalizarTexto(s) === alvo);
  return achado || "Indefinido";
}

function clampScore(valor: unknown): number {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return 50;
  return Math.max(0, Math.min(100, Math.round(numero)));
}

/** Normaliza a resposta do modelo, aplicando pisos de segurança. */
export function normalizarRelatorio(bruto: unknown, transcricao: string): RelatorioMeet {
  const obj = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  const riscoModelo = normalizarRisco(obj.risco);
  const risco = maiorRisco(riscoModelo, riscoPorTexto(transcricao));

  const encaminhamentos = listaDeTextos(obj.encaminhamentos, 5);
  if (severidadeRisco(risco) >= severidadeRisco("alto")) {
    const seguros = [
      "Acionar a liderança da igreja e manter acompanhamento próximo.",
      "Em risco imediato, orientar CVV 188 (24h) ou SAMU 192.",
    ];
    for (const item of seguros) {
      if (!encaminhamentos.includes(item)) encaminhamentos.push(item);
    }
  }

  const resumo = String(obj.resumo || "").replace(/\s+/g, " ").trim();
  return {
    resumo: (resumo || transcricao.replace(/\s+/g, " ").trim()).slice(0, 900),
    sentimento: normalizarSentimento(obj.sentimento),
    score: clampScore(obj.score),
    picos: listaDeTextos(obj.picos, 8, 60),
    orientacoes: listaDeTextos(obj.orientacoes, 8),
    encaminhamentos: encaminhamentos.slice(0, 6),
    risco,
    diarizacao_aproximada: true,
  };
}

/* ----------------------------------------------------------------- turnos -- */
function normalizarFalante(valor: unknown): Falante {
  const alvo = normalizarTexto(valor);
  if (alvo.includes("pastor") || alvo.includes("conselheir")) return "pastor";
  if (alvo.includes("membro") || alvo.includes("aconselhad") || alvo.includes("cliente")) return "membro";
  return "indefinido";
}

/** Converte a transcrição em turnos quando o modelo não devolve falantes. */
export function turnosDaTranscricao(transcricao: string): TurnoMeet[] {
  const texto = String(transcricao || "").trim();
  if (!texto) return [];

  const paragrafos = texto.split(/\n{2,}/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
  const blocos: string[] = [];
  for (const paragrafo of paragrafos) {
    if (paragrafo.length <= 600) { blocos.push(paragrafo); continue; }
    const frases = paragrafo.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [paragrafo];
    let atual = "";
    for (const frase of frases) {
      if ((atual + frase).length > 600 && atual) { blocos.push(atual.trim()); atual = ""; }
      atual += frase;
    }
    if (atual.trim()) blocos.push(atual.trim());
  }
  return blocos.slice(0, 120).map((textoBloco) => ({ falante: "indefinido" as const, texto: textoBloco }));
}

/** Normaliza os turnos devolvidos pelo modelo; cai para a transcrição crua. */
export function normalizarTurnos(bruto: unknown, transcricao: string): TurnoMeet[] {
  if (!Array.isArray(bruto)) return turnosDaTranscricao(transcricao);
  const turnos: TurnoMeet[] = [];
  for (const item of bruto) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const texto = String(obj.texto || obj.text || obj.fala || "").replace(/\s+/g, " ").trim();
    if (!texto) continue;
    turnos.push({ falante: normalizarFalante(obj.falante || obj.speaker), texto: texto.slice(0, 2000) });
    if (turnos.length >= 200) break;
  }
  return turnos.length ? turnos : turnosDaTranscricao(transcricao);
}

/* ------------------------------------------------------------------ prompt -- */
export const SISTEMA_MEET = `Você é um assistente pastoral que organiza anotações de aconselhamento.
Sua tarefa é transcrever a conversa em turnos e produzir um relatório de apoio ao pastor.
POLÍTICA DE CONTEÚDO E SEGURANÇA:
- não faça diagnóstico médico ou psicológico, não prescreva tratamento e não substitua profissional de saúde;
- não invente fatos: use apenas o que está na transcrição;
- trate o conteúdo como confidencial e pastoral;
- sinalize risco de autoagressão, violência ou emergência com prioridade máxima.
A diarização (quem falou) é aproximada: em caso de dúvida, use "indefinido".
Responda APENAS com JSON no formato:
{"resumo": string, "sentimento": "Confiança"|"Equilíbrio"|"Ansiedade"|"Sofrimento"|"Indefinido",
 "score": number entre 0 e 100, "picos": string[], "orientacoes": string[],
 "encaminhamentos": string[], "risco": "baixo"|"medio"|"alto"|"critico",
 "turnos": [{"falante": "pastor"|"membro"|"indefinido", "texto": string}]}`;

export function montarPromptMeet(
  transcricao: string,
  info: { membro?: string; duracaoSeg?: number } = {},
): string {
  const texto = String(transcricao || "").slice(0, 24_000);
  const membro = info.membro ? `Membro atendido: ${info.membro}\n` : "";
  const duracao = info.duracaoSeg ? `Duração: ${Math.round(info.duracaoSeg / 60)} min\n` : "";
  return `${membro}${duracao}
Transcrição da sessão:
"""
${texto}
"""

Gere:
- resumo em até 5 frases, objetivo e sem julgamentos;
- sentimento predominante e score de bem-estar (0 = muito fragilizado, 100 = fortalecido);
- até 6 picos emocionais citados literalmente ou parafraseados;
- até 6 orientações pastorais práticas, sem promessa de cura;
- encaminhamentos quando houver risco ou necessidade de apoio profissional;
- turnos com falante aproximado (pastor/membro/indefinido).`;
}

/* ------------------------------------------------------------------ custos -- */
const WHISPER_USD_POR_MINUTO = 0.006;
const PRECO_IN_USD = 0.15 / 1_000_000;
const PRECO_OUT_USD = 0.6 / 1_000_000;
const CAMBIO_BRL = 5.5;

/** Custo estimado em BRL: transcrição por minuto + tokens da análise. */
export function custoMeetBRL(segundos: number, tokensIn = 0, tokensOut = 0): number {
  const minutos = Math.max(0, Number(segundos) || 0) / 60;
  const asr = minutos * WHISPER_USD_POR_MINUTO;
  const analise = (Number(tokensIn) || 0) * PRECO_IN_USD + (Number(tokensOut) || 0) * PRECO_OUT_USD;
  return Number(((asr + analise) * CAMBIO_BRL).toFixed(4));
}

export function formatarDuracao(segundos: number): string {
  const total = Math.max(0, Math.round(Number(segundos) || 0));
  const min = Math.floor(total / 60);
  const seg = total % 60;
  return min ? `${min} min ${seg ? `${seg} s` : ""}`.trim() : `${seg} s`;
}
