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
  analisarMeetTexto,
  excluirMeetSessao,
  listarMeetSessoes,
  meetStatus,
  obterMeetSessao,
  processarMeet,
} from "../meet";

beforeEach(() => {
  estado.configurado = true;
  estado.resposta = { data: { ok: true }, error: null };
  estado.chamadas.length = 0;
});

describe("cliente React do Meet AI", () => {
  it("consulta o status pela ação status", async () => {
    estado.resposta = {
      data: { ok: true, configurado: true, plano: "premium", limite: 2, usadas: 0, restantes: 2 },
      error: null,
    };
    const resposta = await meetStatus();
    expect(resposta.restantes).toBe(2);
    expect(estado.chamadas[0]).toEqual({ nome: "meet-ai", corpo: { acao: "status" } });
  });

  it("envia o áudio e o consentimento para processar", async () => {
    estado.resposta = {
      data: { ok: true, sessao: { id: "s-1" }, uso: { restantes: 1 } },
      error: null,
    };
    const resposta = await processarMeet({
      audioBase64: "AAAA",
      mimeType: "audio/webm",
      duracaoSeg: 120,
      consentimento: true,
      membroNome: "Maria",
      atendimentoId: "at-1",
    });
    expect(resposta.sessao?.id).toBe("s-1");
    expect(estado.chamadas[0]).toEqual({
      nome: "meet-ai",
      corpo: {
        acao: "processar",
        audioBase64: "AAAA",
        mimeType: "audio/webm",
        duracaoSeg: 120,
        consentimento: true,
        membroNome: "Maria",
        atendimentoId: "at-1",
      },
    });
  });

  it("analisa uma transcrição em texto", async () => {
    estado.resposta = { data: { ok: true, sessao: { id: "s-2" } }, error: null };
    await analisarMeetTexto({ transcricao: "Texto da sessão", consentimento: true });
    expect(estado.chamadas[0]).toEqual({
      nome: "meet-ai",
      corpo: { acao: "analisar", transcricao: "Texto da sessão", consentimento: true },
    });
  });

  it("lista, abre e exclui sessões", async () => {
    estado.resposta = { data: { ok: true, sessoes: [] }, error: null };
    await listarMeetSessoes();
    expect(estado.chamadas[0].corpo).toEqual({ acao: "listar" });

    estado.resposta = { data: { ok: true, sessao: { id: "s-3" } }, error: null };
    await obterMeetSessao("s-3");
    expect(estado.chamadas[1].corpo).toEqual({ acao: "obter", id: "s-3" });

    estado.resposta = { data: { ok: true }, error: null };
    await excluirMeetSessao("s-3");
    expect(estado.chamadas[2].corpo).toEqual({ acao: "excluir", id: "s-3" });
  });

  it("lança o erro devolvido pela Edge (limite, consentimento)", async () => {
    estado.resposta = {
      data: { ok: false, erro: "Limite diário do Meet AI atingido (2 sessões)." },
      error: null,
    };
    await expect(
      processarMeet({
        audioBase64: "AAAA",
        mimeType: "audio/webm",
        duracaoSeg: 60,
        consentimento: true,
      }),
    ).rejects.toThrow("Limite diário do Meet AI atingido");
  });

  it("falha cedo quando o Supabase não está configurado", async () => {
    estado.configurado = false;
    await expect(meetStatus()).rejects.toThrow("Supabase não configurado");
    expect(estado.chamadas).toHaveLength(0);
  });
});
