// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { MeetSessao } from "../../../lib/supabase/meet";
import { relatorioMeetHtml, relatorioMeetTexto } from "../exportar";

const sessao: MeetSessao = {
  id: "s-1",
  membro_nome: "Maria <script>alert(1)</script>",
  origem: "audio",
  duracao_seg: 125,
  transcricao: "Fala da sessão.",
  resumo: "Conversa sobre ansiedade e esperança.",
  sentimento: "Ansiedade",
  score: 42,
  risco: "alto",
  criado_em: "2026-12-04T14:00:00.000Z",
  expira_em: "2027-03-04T14:00:00.000Z",
  relatorio: {
    resumo: "Conversa sobre ansiedade e esperança.",
    sentimento: "Ansiedade",
    score: 42,
    picos: ["choro ao falar da família"],
    orientacoes: ["Manter acompanhamento semanal."],
    encaminhamentos: ["Orientar CVV 188 em caso de crise."],
    risco: "alto",
    diarizacao_aproximada: true,
    turnos: [
      { falante: "pastor", texto: "Como você está?" },
      { falante: "membro", texto: "Melhor, mas ainda ansiosa." },
    ],
  },
};

describe("exportação do relatório do Meet AI", () => {
  it("gera o texto puro com metadados, listas e turnos", () => {
    const texto = relatorioMeetTexto(sessao);
    expect(texto).toContain("RELATÓRIO CONFIDENCIAL");
    expect(texto).toContain("Maria <script>alert(1)</script>");
    expect(texto).toContain("Duração: 2 min 5 s");
    expect(texto).toContain("Risco: ALTO");
    expect(texto).toContain("Bem-estar (0–100): 42");
    expect(texto).toContain("- choro ao falar da família");
    expect(texto).toContain("Pastor: Como você está?");
    expect(texto).toContain("Membro: Melhor, mas ainda ansiosa.");
    expect(texto).toContain("Não substitui avaliação médica ou psicológica.");
  });

  it("gera HTML A4 escapando conteúdo e com a barra de score", () => {
    const html = relatorioMeetHtml(sessao);
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("@page { size: A4;");
    expect(html).toContain("width:42%");
    expect(html).toContain("Risco alto");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("Orientar CVV 188 em caso de crise.");
  });
});
