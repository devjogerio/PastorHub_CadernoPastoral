import { describe, expect, it } from "vitest";
import {
  atrasoRetentativa,
  diaEmSaoPaulo,
  ehConfirmacao,
  ehOptout,
  horaEmSaoPaulo,
  idDaMensagem,
  idSerializado,
  mensagemLembrete,
  normalizarTelefone,
  statusDeAck,
  telefoneDe,
  textoLimpo,
} from "../whatsapp";

describe("normalizarTelefone", () => {
  it("adiciona o DDI 55 em números locais de 10/11 dígitos", () => {
    expect(normalizarTelefone("(11) 98765-4321")).toBe("5511987654321");
    expect(normalizarTelefone("11 3333-4444")).toBe("551133334444");
  });

  it("remove zeros à esquerda e preserva números já completos", () => {
    expect(normalizarTelefone("011 98765-4321")).toBe("5511987654321");
    expect(normalizarTelefone("+55 11 98765-4321")).toBe("5511987654321");
  });

  it("rejeita entradas fora do formato", () => {
    expect(normalizarTelefone("123")).toBeNull();
    expect(normalizarTelefone("")).toBeNull();
    expect(normalizarTelefone(null)).toBeNull();
    expect(normalizarTelefone("1198765432101234")).toBeNull();
  });
});

describe("texto e telefone do webhook", () => {
  it("extrai o telefone do JID do WhatsApp", () => {
    expect(telefoneDe("5511999999999@c.us")).toBe("5511999999999");
    expect(telefoneDe("")).toBe("");
  });

  it("normaliza texto com acento, caixa e pontuação", () => {
    expect(textoLimpo("  SIM! ")).toBe("sim");
    expect(textoLimpo("Não quero.")).toBe("nao quero");
  });

  it("reconhece confirmação e opt-out", () => {
    expect(ehConfirmacao("Sim!")).toBe(true);
    expect(ehConfirmacao("1")).toBe(true);
    expect(ehConfirmacao("2")).toBe(false);
    expect(ehOptout("Não quero.")).toBe(true);
    expect(ehOptout("parar")).toBe(true);
    expect(ehOptout("sim")).toBe(false);
  });
});

describe("ids de mensagem", () => {
  it("lê id direto, objeto serializado e resposta em lista", () => {
    expect(idSerializado({ _serialized: "abc" })).toBe("abc");
    expect(idSerializado("xyz")).toBe("xyz");
    expect(idDaMensagem({ id: "direto" })).toBe("direto");
    expect(idDaMensagem({ response: [{ id: "lista" }] })).toBe("lista");
    expect(idDaMensagem({ response: [{ key: { id: { _serialized: "aninhado" } } }] })).toBe("aninhado");
    expect(idDaMensagem({})).toBeNull();
  });
});

describe("ack e retry", () => {
  it("converte ACK em status sem regredir valores desconhecidos", () => {
    expect(statusDeAck(1)).toBe("enviado");
    expect(statusDeAck(2)).toBe("entregue");
    expect(statusDeAck(3)).toBe("lido");
    expect(statusDeAck(4)).toBe("lido");
    expect(statusDeAck(0)).toBeNull();
    expect(statusDeAck(undefined)).toBeNull();
  });

  it("aplica backoff de 5 e 15 minutos", () => {
    expect(atrasoRetentativa(1)).toBe(5);
    expect(atrasoRetentativa(2)).toBe(15);
    expect(atrasoRetentativa(3)).toBe(15);
  });
});

describe("janela do dia em São Paulo", () => {
  it("calcula 00:00–24:00 no fuso -03", () => {
    const janela = diaEmSaoPaulo(new Date("2026-12-04T02:30:00Z"));
    expect(janela.dia).toBe("2026-12-03");
    expect(janela.inicio).toBe("2026-12-03T03:00:00.000Z");
    expect(janela.fim).toBe("2026-12-04T03:00:00.000Z");
  });

  it("formata a hora e monta a mensagem de lembrete", () => {
    expect(horaEmSaoPaulo("2026-12-04T17:00:00Z")).toBe("14:00");
    const mensagem = mensagemLembrete("Maria", "2026-12-04T17:00:00Z");
    expect(mensagem).toContain("Olá, Maria!");
    expect(mensagem).toContain("hoje às 14:00");
    expect(mensagem).toContain("Responda 1 para confirmar");
  });
});
