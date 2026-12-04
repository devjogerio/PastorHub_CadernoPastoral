import { describe, expect, it } from "vitest";
import {
  LIMITES_MEET,
  custoMeetBRL,
  formatarDuracao,
  limiteDoPlano,
  mensagemLimite,
  montarPromptMeet,
  normalizarRelatorio,
  normalizarRetencao,
  normalizarTurnos,
  riscoPorTexto,
  turnosDaTranscricao,
  validarDuracao,
} from "../meet";

describe("fair-use e limites", () => {
  it("mapeia o plano para o limite diário", () => {
    expect(limiteDoPlano("premium")).toBe(LIMITES_MEET.premium);
    expect(limiteDoPlano("IGREJA")).toBe(LIMITES_MEET.igreja);
    expect(limiteDoPlano("offline")).toBe(0);
    expect(limiteDoPlano("desconhecido")).toBe(0);
  });

  it("explica o bloqueio de plano e o limite atingido", () => {
    expect(mensagemLimite("offline")).toContain("Premium e Igreja");
    expect(mensagemLimite("premium")).toContain("2 sessões");
  });

  it("valida a duração do áudio", () => {
    expect(validarDuracao(4)).toContain("muito curta");
    expect(validarDuracao(901)).toContain("acima do limite");
    expect(validarDuracao(60)).toBeNull();
    expect(validarDuracao("abc")).toContain("muito curta");
  });

  it("normaliza a retenção entre 1 e 3650 dias", () => {
    expect(normalizarRetencao(undefined)).toBe(90);
    expect(normalizarRetencao(0)).toBe(1);
    expect(normalizarRetencao(99999)).toBe(3650);
    expect(normalizarRetencao(30)).toBe(30);
  });
});

describe("risco por texto", () => {
  it("eleva para crítico em fala de autoagressão", () => {
    expect(riscoPorTexto("Às vezes eu quero morrer e não vejo saída.")).toBe("critico");
    expect(riscoPorTexto("Pensei em me matar ontem.")).toBe("critico");
  });

  it("eleva para alto em sinais de crise", () => {
    expect(riscoPorTexto("Estou em desespero, não aguento mais.")).toBe("alto");
    expect(riscoPorTexto("Sinto muita culpa e ansiedade forte.")).toBe("alto");
  });

  it("mantém baixo quando não há sinal", () => {
    expect(riscoPorTexto("Foi uma conversa tranquila sobre gratidão.")).toBe("baixo");
    expect(riscoPorTexto("")).toBe("baixo");
  });
});

describe("normalizarRelatorio", () => {
  it("aplica o piso de segurança mesmo se o modelo subestimar", () => {
    const relatorio = normalizarRelatorio(
      {
        resumo: "Conversa difícil.",
        sentimento: "Sofrimento",
        score: 18,
        risco: "baixo",
        picos: ["choro", "choro", "  medo  "],
        orientacoes: ["Ouvir sem julgar."],
        encaminhamentos: ["Continuar acompanhamento."],
      },
      "O membro disse que queria morrer.",
    );

    expect(relatorio.risco).toBe("critico");
    expect(relatorio.encaminhamentos).toContain(
      "Em risco imediato, orientar CVV 188 (24h) ou SAMU 192.",
    );
    expect(relatorio.picos).toEqual(["choro", "medo"]);
    expect(relatorio.score).toBe(18);
  });

  it("normaliza sentimento, score e listas", () => {
    const relatorio = normalizarRelatorio(
      {
        resumo: "  Resumo   com espaços. ",
        sentimento: "confianca",
        score: 140,
        picos: ["a", "b"],
        orientacoes: ["x"],
      },
      "transcrição",
    );
    expect(relatorio.resumo).toBe("Resumo com espaços.");
    expect(relatorio.sentimento).toBe("Confiança");
    expect(relatorio.score).toBe(100);
    expect(relatorio.diarizacao_aproximada).toBe(true);
    expect(relatorio.risco).toBe("baixo");
  });

  it("cai para a transcrição quando não há resumo", () => {
    const relatorio = normalizarRelatorio({}, "  texto   da sessão ");
    expect(relatorio.resumo).toBe("texto da sessão");
    expect(relatorio.sentimento).toBe("Indefinido");
    expect(relatorio.score).toBe(50);
  });
});

describe("turnos", () => {
  it("normaliza falantes devolvidos pelo modelo", () => {
    const turnos = normalizarTurnos(
      [
        { falante: "Pastor", texto: "Como você está?" },
        { speaker: "aconselhado", texto: "  Melhor hoje. " },
        { falante: "outro", texto: "Silêncio" },
        { falante: "membro", texto: "" },
      ],
      "fallback",
    );
    expect(turnos).toEqual([
      { falante: "pastor", texto: "Como você está?" },
      { falante: "membro", texto: "Melhor hoje." },
      { falante: "indefinido", texto: "Silêncio" },
    ]);
  });

  it("divide a transcrição em parágrafos quando o modelo não devolve turnos", () => {
    const turnos = turnosDaTranscricao("Primeiro parágrafo.\n\nSegundo parágrafo.");
    expect(turnos).toHaveLength(2);
    expect(turnos[0]).toEqual({ falante: "indefinido", texto: "Primeiro parágrafo." });
  });

  it("usa a transcrição como fallback de turnos vazios", () => {
    const turnos = normalizarTurnos([], "Sessão única.");
    expect(turnos).toEqual([{ falante: "indefinido", texto: "Sessão única." }]);
  });
});

describe("prompt e custos", () => {
  it("monta o prompt com membro, duração e transcrição", () => {
    const prompt = montarPromptMeet("Fala do membro", { membro: "Maria", duracaoSeg: 600 });
    expect(prompt).toContain("Membro atendido: Maria");
    expect(prompt).toContain("Duração: 10 min");
    expect(prompt).toContain("Fala do membro");
    expect(prompt).toContain("encaminhamentos");
  });

  it("estima o custo do Whisper e da análise em BRL", () => {
    // 10 min de áudio = US$ 0,06 → R$ 0,33
    expect(custoMeetBRL(600)).toBe(0.33);
    expect(custoMeetBRL(0, 1_000_000, 1_000_000)).toBeGreaterThan(4);
    expect(custoMeetBRL(-10)).toBe(0);
  });

  it("formata a duração para exibição", () => {
    expect(formatarDuracao(65)).toBe("1 min 5 s");
    expect(formatarDuracao(120)).toBe("2 min");
    expect(formatarDuracao(42)).toBe("42 s");
  });
});
