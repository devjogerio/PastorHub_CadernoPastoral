import { beforeEach, describe, expect, it, vi } from "vitest";

type Chamada = { nome: string; corpo: Record<string, unknown> };

const estado = vi.hoisted(() => ({
  configurado: true,
  resposta: { data: { ok: true } as Record<string, unknown>, error: null as unknown },
  chamadas: [] as Chamada[],
}));

vi.mock("../../supabase", () => ({
  isSupabaseConfigured: () => estado.configurado,
  supabase: {
    functions: {
      invoke: vi.fn(async (nome: string, opcoes?: { body?: Record<string, unknown> }) => {
        estado.chamadas.push({ nome, corpo: opcoes?.body || {} });
        return estado.resposta;
      }),
    },
  },
}));

import { consumoIA, metricasAdmin } from "../adminRelatorios";

beforeEach(() => {
  estado.configurado = true;
  estado.resposta = { data: { ok: true }, error: null };
  estado.chamadas.length = 0;
});

describe("cliente React dos relatórios admin", () => {
  it("busca as métricas da proposta", async () => {
    estado.resposta = {
      data: {
        ok: true,
        usuarios: { total: 10, novos30d: 3 },
        assinaturas: { total: 2, porStatus: { ativa: 2 }, ativas: 2, mrr: 199.8, churn: 0 },
        beta: { total: 25, convidados: 5 },
        whatsapp: { enviados30d: 40, falhas30d: 0, confirmacoes: 6 },
        ia: { custo30d: 12.5, chamadas30d: 88, limite: 200, alerta: { nivel: "ok", mensagem: "ok" } },
        alertas: [],
      },
      error: null,
    };
    const resposta = await metricasAdmin();
    expect(resposta.assinaturas.mrr).toBe(199.8);
    expect(resposta.beta.total).toBe(25);
    expect(estado.chamadas[0]).toEqual({ nome: "admin-relatorios", corpo: { acao: "metricas" } });
  });

  it("busca a série de custo de IA com o nº de dias", async () => {
    estado.resposta = {
      data: { ok: true, serie: [{ dia: "2026-12-04", chamadas: 2, custo: 0.4 }], total: { custo: 0.4, chamadas: 2 } },
      error: null,
    };
    const resposta = await consumoIA(14);
    expect(resposta.serie).toHaveLength(1);
    expect(estado.chamadas[0]).toEqual({ nome: "admin-relatorios", corpo: { acao: "consumo-ia", dias: 14 } });
  });

  it("propaga o erro de acesso (não admin)", async () => {
    estado.resposta = { data: { ok: false, erro: "Apenas administradores." }, error: null };
    await expect(metricasAdmin()).rejects.toThrow("Apenas administradores.");
  });

  it("falha cedo quando o Supabase não está configurado", async () => {
    estado.configurado = false;
    await expect(consumoIA()).rejects.toThrow("Supabase não configurado");
    expect(estado.chamadas).toHaveLength(0);
  });
});
