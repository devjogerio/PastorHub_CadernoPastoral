// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  analisarTranscricaoLocal,
  riscoLocal,
  sessaoLocal,
  turnosLocais,
} from "../meetLocal";

describe("análise local do Meet AI (modo demo)", () => {
  it("eleva risco para crítico e injeta CVV nos encaminhamentos", () => {
    const relatorio = analisarTranscricaoLocal(
      "O membro disse que queria morrer e que pensou em me matar. Falou com culpa e desespero.",
      { membro: "Maria", duracaoSeg: 600 },
    );
    expect(relatorio.risco).toBe("critico");
    expect(relatorio.score).toBeLessThanOrEqual(15);
    expect(relatorio.encaminhamentos).toContain(
      "Em risco imediato, orientar CVV 188 (24h) ou SAMU 192.",
    );
    expect(["Ansiedade", "Sofrimento"]).toContain(relatorio.sentimento);
  });

  it("reconhece sentimento positivo em conversa de gratidão", () => {
    const relatorio = analisarTranscricaoLocal(
      "Estou com muita gratidão e esperança depois da campanha. Sinto a paz de Deus e estou melhor a cada dia.",
    );
    expect(relatorio.risco).toBe("baixo");
    expect(relatorio.sentimento).toBe("Confiança");
    expect(relatorio.score).toBeGreaterThan(50);
    expect(relatorio.encaminhamentos).toHaveLength(0);
  });

  it("classifica ansiedade leve e gera orientações pastorais", () => {
    const relatorio = analisarTranscricaoLocal(
      "Estou ansiosa com o trabalho e com medo do futuro, mas mantenho a fé. Preciso de oração e apoio.",
    );
    expect(["Ansiedade", "Sofrimento", "Equilíbrio"]).toContain(relatorio.sentimento);
    expect(relatorio.orientacoes.length).toBeGreaterThanOrEqual(3);
    expect(relatorio.picos.length).toBeGreaterThan(0);
    expect(relatorio.resumo).toContain("Predominância");
  });

  it("detecta risco por palavra isolada", () => {
    expect(riscoLocal("falei de suicidio hoje")).toBe("critico");
    expect(riscoLocal("sinto pânico às vezes")).toBe("alto");
    expect(riscoLocal("")).toBe("baixo");
  });

  it("usa prefixos Pastor:/Membro: para diarização", () => {
    const turnos = turnosLocais(
      "Pastor: Como você está?\nMembro: Melhor hoje, com paz.",
    );
    expect(turnos).toEqual([
      { falante: "pastor", texto: "Como você está?" },
      { falante: "membro", texto: "Melhor hoje, com paz." },
    ]);
  });

  it("monta a sessão local no formato do backend", () => {
    const sessao = sessaoLocal(
      "Conversa tranquila sobre gratidão e esperança na família, com fé e paz.",
      { membro: "Ana", duracaoSeg: 900, origem: "texto" },
    );
    expect(sessao.id).toMatch(/^local-\d+$/);
    expect(sessao.origem).toBe("texto");
    expect(sessao.duracao_seg).toBe(900);
    expect(sessao.relatorio.diarizacao_aproximada).toBe(true);
    expect(sessao.relatorio.modelo).toBe("local");
    expect(sessao.expira_em > sessao.criado_em).toBe(true);
  });
});
