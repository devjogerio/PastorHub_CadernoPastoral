// ============================================================
// Meet AI em modo demo (sem Supabase): análise local da
// transcrição, no dispositivo. Mesmas regras de segurança da
// Edge (_shared/meet.ts) em versão compacta, mais leve o
// suficiente para rodar offline no PWA/APK.
// ============================================================

export type MeetRisco = "baixo" | "medio" | "alto" | "critico";
export type MeetFalante = "pastor" | "membro" | "indefinido";

export interface MeetTurno {
  falante: MeetFalante;
  texto: string;
}

export interface MeetRelatorioLocal {
  resumo: string;
  sentimento: string;
  score: number;
  picos: string[];
  orientacoes: string[];
  encaminhamentos: string[];
  risco: MeetRisco;
  turnos: MeetTurno[];
  diarizacao_aproximada: boolean;
  modelo: "local";
}

const CRITICAS = [
  "suicid", "me matar", "queria morrer", "quero morrer", "tirar minha vida",
  "autoagress", "me cortar", "me machucar", "nao quero mais viver",
  "estupro", "abuso sexual", "violencia domestica", "me bater",
];
const ALTAS = [
  "desespero", "desesperad", "nao aguento mais", "sem saida", "culpa",
  "panico", "crise", "ameaca", "medo de morrer", "insonia", "depress",
  "ansiedade forte",
];
const TRISTEZA = [
  "triste", "chor", "sofr", "dor", "solidao", "sozinh", "perdi", "perda",
  "ansios", "medo", "cansa", "exaust", "sobrecarregad", "fracass", "duvid",
  "culpa",
];
const POSITIVAS = [
  "gratid", "esperan", "alegr", "paz", "confian", "força", "forca",
  "melhor", "bem", "vitoria", "gracas a deus", "fé", "fe em deus", "abraçad",
];

function normalizar(valor: unknown): string {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function frasesDe(texto: string): string[] {
  return String(texto || "")
    .replace(/\s+/g, " ")
    .match(/[^.!?]+[.!?]+|[^.!?]+$/g)
    ?.map((frase) => frase.trim())
    .filter(Boolean) || [];
}

function contarGrupos(textoNormalizado: string, grupo: string[]): number {
  return grupo.reduce((total, palavra) => {
    const ocorrencias = textoNormalizado.split(palavra).length - 1;
    return total + ocorrencias;
  }, 0);
}

/** Risco conservador por palavras-chave (mesma lista da Edge). */
export function riscoLocal(texto: string): MeetRisco {
  const alvo = normalizar(texto);
  if (!alvo) return "baixo";
  if (CRITICAS.some((p) => alvo.includes(p))) return "critico";
  if (ALTAS.some((p) => alvo.includes(p))) return "alto";
  return "baixo";
}

/** Análise extrativa local: sentimento, score, picos e orientações. */
export function analisarTranscricaoLocal(
  transcricao: string,
  info: { membro?: string; duracaoSeg?: number } = {},
): MeetRelatorioLocal {
  const texto = String(transcricao || "").replace(/\s+/g, " ").trim();
  const alvo = normalizar(texto);
  const frases = frasesDe(texto);
  const risco = riscoLocal(texto);

  const tristezas = contarGrupos(alvo, TRISTEZA);
  const positivas = contarGrupos(alvo, POSITIVAS);
  let sentimento = "Equilíbrio";
  if (risco === "alto" || risco === "critico" || tristezas > positivas + 1) {
    sentimento = tristezas >= 4 ? "Sofrimento" : "Ansiedade";
  } else if (positivas > tristezas + 1) {
    sentimento = "Confiança";
  }

  let score = 50 + positivas * 8 - tristezas * 10;
  if (risco === "alto") score = Math.min(score, 30);
  if (risco === "critico") score = Math.min(score, 15);
  score = Math.max(0, Math.min(100, score));

  const picos = frases
    .filter((frase) => {
      const alvoFrase = normalizar(frase);
      return (
        contarGrupos(alvoFrase, TRISTEZA) > 0 ||
        contarGrupos(alvoFrase, ALTAS) > 0 ||
        contarGrupos(alvoFrase, CRITICAS) > 0
      );
    })
    .slice(0, 4);

  const resumoBase = frases.slice(0, 3).join(" ");
  const duracao = info.duracaoSeg
    ? ` Sessão de aproximadamente ${Math.round(info.duracaoSeg / 60)} minutos.`
    : "";
  const membro = info.membro ? ` Sessão com ${info.membro}.` : "";
  const resumo = [
    (resumoBase || "Transcrição sem conteúdo suficiente para resumo.").slice(0, 320),
    `Predominância de ${sentimento.toLowerCase()}.${membro}${duracao}`,
  ]
    .join(" ")
    .trim();

  const orientacoes: string[] = [
    "Ouvir sem julgar e acolher antes de aconselhar.",
    sentimento === "Confiança"
      ? "Celebrar os avanços e registrar a gratidão no caderno."
      : "Rezar com o membro e lembrar das promessas de Deus para a situação.",
    "Definir próximo passo prático e data de retorno.",
  ];
  if (tristezas >= 3) {
    orientacoes.splice(2, 0, "Considerar série de encontros semanais por um mês.");
  }

  const encaminhamentos: string[] = [];
  if (severidade(risco) >= severidade("alto")) {
    encaminhamentos.push(
      "Acionar a liderança da igreja e manter acompanhamento próximo.",
      "Em risco imediato, orientar CVV 188 (24h) ou SAMU 192.",
    );
  }
  if (tristezas >= 3) {
    encaminhamentos.push("Avaliar apoio profissional cristão (psicólogo ou conselheiro).");
  }

  return {
    resumo,
    sentimento,
    score,
    picos,
    orientacoes,
    encaminhamentos,
    risco,
    turnos: turnosLocais(texto),
    diarizacao_aproximada: true,
    modelo: "local",
  };
}

function severidade(risco: MeetRisco): number {
  return ["baixo", "medio", "alto", "critico"].indexOf(risco);
}

/** Turnos: respeita prefixos "Pastor:"/"Membro:" quando existirem. */
export function turnosLocais(texto: string): MeetTurno[] {
  const linhas = String(texto || "")
    .split(/\n+/)
    .map((linha) => linha.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (!linhas.length) return [];

  const comPrefixo = linhas.every((linha) =>
    /^(pastor|membro|conselheir\w*|aconseh\w*)\s*:/i.test(linha),
  );
  if (comPrefixo) {
    return linhas.slice(0, 120).map((linha) => {
      const separador = linha.indexOf(":");
      const rotulo = normalizar(linha.slice(0, separador));
      const falante: MeetFalante = rotulo.includes("pastor") || rotulo.includes("conselheir")
        ? "pastor"
        : rotulo.includes("membro") || rotulo.includes("aconseh")
          ? "membro"
          : "indefinido";
      return { falante, texto: linha.slice(separador + 1).trim() };
    });
  }
  // Sem prefixos: turnos por parágrafo/frase longa, falante indefinido.
  return linhas.slice(0, 120).map((linha) => ({ falante: "indefinido" as const, texto: linha }));
}

/** Sessão no mesmo formato do backend, para reutilizar a UI e a exportação. */
export function sessaoLocal(
  transcricao: string,
  info: { membro?: string; duracaoSeg?: number; origem?: "audio" | "texto" } = {},
) {
  const relatorio = analisarTranscricaoLocal(transcricao, info);
  const agora = new Date();
  const expira = new Date(agora.getTime() + 90 * 86_400_000);
  return {
    id: `local-${agora.getTime()}`,
    membro_nome: info.membro || "",
    origem: info.origem || "texto",
    duracao_seg: Math.max(0, Math.round(Number(info.duracaoSeg || 0))),
    transcricao,
    resumo: relatorio.resumo,
    sentimento: relatorio.sentimento,
    score: relatorio.score,
    risco: relatorio.risco,
    relatorio,
    criado_em: agora.toISOString(),
    expira_em: expira.toISOString(),
    modelo: "local",
  };
}
