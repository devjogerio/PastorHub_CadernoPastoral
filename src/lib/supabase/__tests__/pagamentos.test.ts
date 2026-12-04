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

import {
  assinarPlano,
  cancelarAssinatura,
  listarCobrancas,
  pagamentosStatus,
  relatorioPagamentos,
} from "../pagamentos";

beforeEach(() => {
  estado.configurado = true;
  estado.resposta = { data: { ok: true }, error: null };
  estado.chamadas.length = 0;
});

describe("cliente React de pagamentos", () => {
  it("consulta status, gateways e tabela de preços", async () => {
    estado.resposta = {
      data: {
        ok: true,
        gateways: { asaas: true, mercadopago: true },
        sandbox: true,
        assinatura: null,
        cobrancas: [],
        tabela: { premium: { mensal: 49.9, anual: 598.8 } },
      },
      error: null,
    };
    const resposta = await pagamentosStatus();
    expect(resposta.gateways.asaas).toBe(true);
    expect(resposta.tabela.premium.mensal).toBe(49.9);
    expect(estado.chamadas[0]).toEqual({ nome: "pagamentos", corpo: { acao: "status" } });
  });

  it("envia plano, ciclo, gateway e documento para assinar", async () => {
    estado.resposta = {
      data: { ok: true, cobranca: { id: "c-1" }, pixCopiaCola: "00020126...", checkoutUrl: null },
      error: null,
    };
    const resposta = await assinarPlano({
      plano: "premium",
      ciclo: "mensal",
      gateway: "asaas",
      metodo: "pix",
      email: "pastor@igreja.com",
      nome: "Pastor Silva",
      documento: "12345678909",
    });
    expect(resposta.pixCopiaCola).toBe("00020126...");
    expect(estado.chamadas[0]).toEqual({
      nome: "pagamentos",
      corpo: {
        acao: "assinar",
        plano: "premium",
        ciclo: "mensal",
        gateway: "asaas",
        metodo: "pix",
        email: "pastor@igreja.com",
        nome: "Pastor Silva",
        documento: "12345678909",
      },
    });
  });

  it("assina no Mercado Pago sem documento", async () => {
    await assinarPlano({
      plano: "igreja",
      ciclo: "anual",
      gateway: "mercadopago",
      metodo: "cartao",
      email: "pastor@igreja.com",
    });
    expect(estado.chamadas[0].corpo).toMatchObject({ gateway: "mercadopago", ciclo: "anual" });
  });

  it("lista cobranças e cancela a assinatura", async () => {
    estado.resposta = { data: { ok: true, cobrancas: [] }, error: null };
    await listarCobrancas();
    expect(estado.chamadas[0].corpo).toEqual({ acao: "cobrancas" });

    estado.resposta = { data: { ok: true, gatewayOk: true }, error: null };
    await cancelarAssinatura();
    expect(estado.chamadas[1].corpo).toEqual({ acao: "cancelar" });
  });

  it("busca o relatório financeiro do admin", async () => {
    estado.resposta = {
      data: { ok: true, total: 3, mrr: 199.8, inadimplentes: 1, porStatus: { ativa: 3 } },
      error: null,
    };
    const resposta = await relatorioPagamentos();
    expect(resposta.mrr).toBe(199.8);
    expect(estado.chamadas[0]).toEqual({ nome: "pagamentos", corpo: { acao: "relatorio" } });
  });

  it("lança o erro devolvido pela Edge", async () => {
    estado.resposta = {
      data: { ok: false, erro: "Informe CPF ou CNPJ para cobrança via Asaas." },
      error: null,
    };
    await expect(
      assinarPlano({
        plano: "premium",
        ciclo: "mensal",
        gateway: "asaas",
        email: "pastor@igreja.com",
      }),
    ).rejects.toThrow("Informe CPF ou CNPJ");
  });

  it("falha cedo quando o Supabase não está configurado", async () => {
    estado.configurado = false;
    await expect(pagamentosStatus()).rejects.toThrow("Supabase não configurado");
    expect(estado.chamadas).toHaveLength(0);
  });
});
