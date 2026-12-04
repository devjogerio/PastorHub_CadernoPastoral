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
  agendarLembretesDoDia,
  enviarLembreteWhatsApp,
  enviarWhatsApp,
  whatsappStatus,
} from "../whatsapp";

beforeEach(() => {
  estado.configurado = true;
  estado.resposta = { data: { ok: true }, error: null };
  estado.chamadas.length = 0;
});

describe("cliente React de WhatsApp", () => {
  it("consulta o status pela ação status", async () => {
    estado.resposta = {
      data: { ok: true, configurado: true, conectado: true, status: "CONNECTED" },
      error: null,
    };
    const resposta = await whatsappStatus();
    expect(resposta.conectado).toBe(true);
    expect(estado.chamadas[0]).toEqual({ nome: "whatsapp", corpo: { acao: "status" } });
  });

  it("monta o lembrete com nome, horário e template", async () => {
    await enviarLembreteWhatsApp({
      telefone: "5511987654321",
      nome: "Maria",
      hora: "Hoje, 14:00",
      atendimentoId: "at-1",
      idempotencyKey: "demo:1:2026-12-04",
    });

    const chamada = estado.chamadas[0];
    expect(chamada.nome).toBe("whatsapp");
    expect(chamada.corpo).toMatchObject({
      acao: "enviar",
      telefone: "5511987654321",
      atendimentoId: "at-1",
      idempotencyKey: "demo:1:2026-12-04",
      template: "lembrete",
    });
    expect(chamada.corpo.mensagem).toContain("Olá, Maria!");
    expect(chamada.corpo.mensagem).toContain("(Hoje, 14:00)");
    expect(chamada.corpo.mensagem).toContain("Responda 1 para confirmar");
  });

  it("devolve a flag de duplicado sem lançar erro", async () => {
    estado.resposta = { data: { ok: true, duplicado: true, status: "fila" }, error: null };
    const resposta = await enviarWhatsApp({ telefone: "5511987654321", mensagem: "Teste" });
    expect(resposta.duplicado).toBe(true);
  });

  it("lança o erro devolvido pela Edge (opt-out, validação)", async () => {
    estado.resposta = { data: { ok: false, erro: "Este telefone pediu opt-out." }, error: null };
    await expect(
      enviarWhatsApp({ telefone: "5511987654321", mensagem: "Teste" }),
    ).rejects.toThrow("Este telefone pediu opt-out.");
  });

  it("agenda os lembretes do dia", async () => {
    estado.resposta = { data: { ok: true, enfileirados: 3, enviados: 2 }, error: null };
    const resposta = await agendarLembretesDoDia();
    expect(resposta.enfileirados).toBe(3);
    expect(estado.chamadas[0].corpo).toEqual({ acao: "agendar-hoje" });
  });

  it("falha cedo quando o Supabase não está configurado", async () => {
    estado.configurado = false;
    await expect(whatsappStatus()).rejects.toThrow("Supabase não configurado");
    expect(estado.chamadas).toHaveLength(0);
  });
});
