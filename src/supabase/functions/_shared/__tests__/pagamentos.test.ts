import { describe, expect, it } from "vitest";
import {
  baseAsaas,
  billingTypeAsaas,
  dataVencimento,
  deveBloquear,
  diasAtraso,
  gatewayValido,
  gatewaysDisponiveis,
  mrrBRL,
  manifestoAssinaturaMP,
  parseEventoAsaas,
  parseNotificacaoMP,
  precoBRL,
  proximaCobranca,
  separarAssinaturaMP,
  statusAssinaturaDe,
  statusCobrancaDe,
} from "../pagamentos";

describe("preços e planos", () => {
  it("aplica a tabela autoritativa por plano e ciclo", () => {
    expect(precoBRL("premium", "mensal")).toBe(49.9);
    expect(precoBRL("Premium", "anual")).toBe(598.8);
    expect(precoBRL("Igreja", "mensal")).toBe(149.9);
    expect(precoBRL("igreja", "anual")).toBe(1499);
    expect(precoBRL("offline", "mensal")).toBeNull();
    expect(precoBRL(null, null)).toBeNull();
  });

  it("normaliza apelidos de gateway", () => {
    const cfg = { asaas: true, mercadopago: true };
    expect(gatewayValido("Asaas", cfg)).toBe("asaas");
    expect(gatewayValido("Mercado Pago", cfg)).toBe("mercadopago");
    expect(gatewayValido("mp", cfg)).toBe("mercadopago");
    expect(gatewayValido("pix", cfg)).toBeNull();
    expect(gatewayValido("asaas", { asaas: false, mercadopago: true })).toBeNull();
  });

  it("lista apenas gateways configurados", () => {
    expect(gatewaysDisponiveis({ asaas: true, mercadopago: false })).toEqual(["asaas"]);
    expect(gatewaysDisponiveis({ asaas: true, mercadopago: true })).toEqual(["asaas", "mercadopago"]);
  });
});

describe("status", () => {
  it("normaliza status do Asaas", () => {
    expect(statusCobrancaDe("asaas", "PENDING")).toBe("pendente");
    expect(statusCobrancaDe("asaas", "RECEIVED")).toBe("paga");
    expect(statusCobrancaDe("asaas", "OVERDUE")).toBe("atrasada");
    expect(statusCobrancaDe("asaas", "CANCELED")).toBe("cancelada");
    expect(statusCobrancaDe("asaas", "desconhecido")).toBe("pendente");
  });

  it("normaliza status do Mercado Pago", () => {
    expect(statusCobrancaDe("mercadopago", "approved")).toBe("paga");
    expect(statusCobrancaDe("mercadopago", "in_process")).toBe("pendente");
    expect(statusCobrancaDe("mercadopago", "charged_back")).toBe("reembolsada");
  });

  it("deriva o status da assinatura da cobrança", () => {
    expect(statusAssinaturaDe("paga")).toBe("ativa");
    expect(statusAssinaturaDe("confirmada")).toBe("ativa");
    expect(statusAssinaturaDe("atrasada")).toBe("atrasada");
    expect(statusAssinaturaDe("reembolsada")).toBe("cancelada");
    expect(statusAssinaturaDe("pendente")).toBe("pendente");
  });
});

describe("datas e tolerância", () => {
  it("avança o mês preservando o dia e limita a 28 de fevereiro", () => {
    const base = new Date("2026-01-31T10:00:00.000Z");
    expect(proximaCobranca("mensal", base)).toBe("2026-02-28T10:00:00.000Z");
    const normal = new Date("2026-01-15T10:00:00.000Z");
    expect(proximaCobranca("mensal", normal)).toBe("2026-02-15T10:00:00.000Z");
    const dezembro = new Date("2026-12-05T10:00:00.000Z");
    expect(proximaCobranca("mensal", dezembro)).toBe("2027-01-05T10:00:00.000Z");
  });

  it("avança 365 dias no ciclo anual e devolve data ISO de vencimento", () => {
    const base = new Date("2026-03-10T12:00:00.000Z");
    expect(proximaCobranca("anual", base)).toBe("2027-03-10T12:00:00.000Z");
    expect(dataVencimento(base)).toBe("2026-03-10");
  });

  it("conta dias de atraso e decide bloqueio com tolerância", () => {
    const agora = new Date("2026-12-10T12:00:00.000Z");
    expect(diasAtraso("2026-12-08T12:00:00.000Z", agora)).toBe(2);
    expect(diasAtraso("data inválida", agora)).toBe(0);
    expect(deveBloquear("2026-12-06T12:00:00.000Z", 7, agora)).toBe(false);
    expect(deveBloquear("2026-12-01T12:00:00.000Z", 7, agora)).toBe(true);
    expect(deveBloquear("2026-11-30T12:00:00.000Z", 0, agora)).toBe(true);
  });
});

describe("MRR", () => {
  it("soma mensais e anual rateado, ignorando canceladas", () => {
    const mrr = mrrBRL([
      { plano: "premium", ciclo: "mensal", status: "ativa" },
      { plano: "Igreja", ciclo: "mensal", status: "atrasada" },
      { plano: "premium", ciclo: "anual", status: "ativa" },
      { plano: "igreja", ciclo: "anual", status: "cancelada" },
      { plano: "offline", ciclo: "mensal", status: "ativa" },
    ]);
    expect(mrr).toBe(Number((49.9 + 149.9 + 598.8 / 12).toFixed(2)));
    expect(mrrBRL([])).toBe(0);
  });
});

describe("webhook Asaas", () => {
  it("extrai pagamento, assinatura e status", () => {
    const evento = parseEventoAsaas({
      event: "PAYMENT_CONFIRMED",
      payment: {
        id: "pay_123",
        subscription: "sub_9",
        billingType: "PIX",
        value: 49.9,
        status: "CONFIRMED",
        externalReference: "at-1",
      },
    });
    expect(evento).not.toBeNull();
    expect(evento?.eventoId).toBe("PAYMENT_CONFIRMED:pay_123");
    expect(evento?.assinaturaId).toBe("sub_9");
    expect(evento?.status).toBe("confirmada");
    expect(evento?.valor).toBe(49.9);
    expect(evento?.externalReference).toBe("at-1");
  });

  it("trata PAYMENT_REFUND como reembolso e rejeita payload sem id", () => {
    const evento = parseEventoAsaas({ event: "PAYMENT_REFUND", payment: { id: "pay_1", status: "PENDING" } });
    expect(evento?.status).toBe("reembolsada");
    expect(parseEventoAsaas({ event: "PAYMENT_CREATED", payment: {} })).toBeNull();
    expect(parseEventoAsaas(null)).toBeNull();
  });
});

describe("webhook Mercado Pago", () => {
  it("lê body novo {action, data.id}", () => {
    const n = parseNotificacaoMP({ action: "payment.updated", data: { id: "123" } });
    expect(n).toEqual({ tipo: "payment", id: "123", assinaturaId: null });
  });

  it("lê formato antigo {topic, resource} e preapproval", () => {
    expect(parseNotificacaoMP({ topic: "payment", resource: "456" })?.id).toBe("456");
    const n = parseNotificacaoMP({ action: "payment.updated", data: { id: "1" }, preapproval_id: "pa_2" });
    expect(n?.assinaturaId).toBe("pa_2");
    expect(parseNotificacaoMP({ data: {} })).toBeNull();
  });

  it("monta o manifesto do HMAC na ordem exata", () => {
    expect(manifestoAssinaturaMP("123", "req-1", "1700000000")).toBe(
      "id:123;request-id:req-1;ts:1700000000;",
    );
  });

  it("separa ts e v1 do cabeçalho x-signature", () => {
    const separada = separarAssinaturaMP("ts=1700000000,v1=abc123");
    expect(separada).toEqual({ ts: "1700000000", v1: "abc123" });
    expect(separarAssinaturaMP("v1=abc")).toBeNull();
    expect(separarAssinaturaMP("")).toBeNull();
  });
});

describe("API do Asaas", () => {
  it("escolhe sandbox ou produção", () => {
    expect(baseAsaas(true)).toBe("https://api-sandbox.asaas.com/v3");
    expect(baseAsaas(false)).toBe("https://api.asaas.com/v3");
  });

  it("mapeia o método de cobrança", () => {
    expect(billingTypeAsaas("pix")).toBe("PIX");
    expect(billingTypeAsaas("cartao")).toBe("CREDIT_CARD");
    expect(billingTypeAsaas("boleto")).toBe("BOLETO");
    expect(billingTypeAsaas(undefined)).toBe("PIX");
  });
});
