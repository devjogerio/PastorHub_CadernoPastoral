import { describe, expect, it } from "vitest";
import {
  alertaDeCusto,
  churnPercent,
  limiteCustoIA,
  serieDeConsumo,
  somaConsumo,
  ultimosDias,
} from "../relatorios";

describe("alerta de custo de IA", () => {
  it("mantém ok abaixo de 70% do limite", () => {
    const alerta = alertaDeCusto(100, 200);
    expect(alerta.nivel).toBe("ok");
  });

  it("avisa a partir de 70% do limite", () => {
    const alerta = alertaDeCusto(150, 200);
    expect(alerta.nivel).toBe("atencao");
    expect(alerta.mensagem).toContain("75%");
  });

  it("fica crítico ao atingir o limite", () => {
    const alerta = alertaDeCusto(220.5, 200);
    expect(alerta.nivel).toBe("critico");
    expect(alerta.mensagem).toContain("220.50");
  });

  it("usa o limite padrão quando a env é inválida", () => {
    expect(limiteCustoIA(undefined)).toBe(200);
    expect(limiteCustoIA("-10")).toBe(200);
    expect(limiteCustoIA("350")).toBe(350);
  });
});

describe("churn", () => {
  it("calcula canceladas sobre a base ativa + cancelada", () => {
    expect(churnPercent(3, 27)).toBe(10);
    expect(churnPercent(0, 10)).toBe(0);
    expect(churnPercent(0, 0)).toBe(0);
    expect(churnPercent("2", "18")).toBe(10);
  });
});

describe("série de consumo de IA", () => {
  it("lista os últimos N dias em ordem crescente", () => {
    const dias = ultimosDias(7, new Date("2026-12-04T12:00:00.000Z"));
    expect(dias).toHaveLength(7);
    expect(dias[6]).toBe("2026-12-04");
    expect(dias[0]).toBe("2026-11-28");
  });

  it("preenche dias sem consumo com zero e soma duplicados", () => {
    const serie = serieDeConsumo(
      [
        { dia: "2026-12-03", chamadas: 5, custo_brl: 1.2 },
        { dia: "2026-12-03", chamadas: 2, custo_brl: 0.8 },
        { dia: "2026-12-04", chamadas: 1, custo_brl: 0.1 },
      ],
      3,
      new Date("2026-12-04T12:00:00.000Z"),
    );
    expect(serie.map((p) => p.dia)).toEqual(["2026-12-02", "2026-12-03", "2026-12-04"]);
    expect(serie[0]).toEqual({ dia: "2026-12-02", chamadas: 0, custo: 0 });
    expect(serie[1]).toEqual({ dia: "2026-12-03", chamadas: 7, custo: 2 });
    expect(serie[2].chamadas).toBe(1);
  });

  it("soma o consumo total ignorando valores sujos", () => {
    const total = somaConsumo([
      { dia: "d1", chamadas: 3, custo_brl: 1.5 },
      { dia: "d2", chamadas: null, custo_brl: "x" },
    ]);
    expect(total).toEqual({ custo: 1.5, chamadas: 3 });
  });
});
