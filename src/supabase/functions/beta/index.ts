// =============================================================================
// SUPABASE EDGE FUNCTION — beta (lista de espera do site, F6.1)
// -----------------------------------------------------------------------------
// Endpoint público: grava a inscrição do beta fechado em `beta_inscricoes`
// (service role) e evita spam com honeypot + limite por IP em memória.
//
// Deploy: supabase functions deploy beta --no-verify-jwt
// =============================================================================
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { erroEvento, logEvento } from "../_shared/logs.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LIMITE_POR_IP = 5;          // inscrições por janela
const JANELA_MS = 60 * 60_000;    // 1 hora

/** Rate limit simples em memória (por instância; suficiente contra bots casuais). */
const tentativas = new Map<string, number[]>();

function excessoDeTentativas(ip: string): boolean {
  const agora = Date.now();
  const lista = (tentativas.get(ip) || []).filter((t) => agora - t < JANELA_MS);
  lista.push(agora);
  tentativas.set(ip, lista);
  if (tentativas.size > 5_000) tentativas.clear();
  return lista.length > LIMITE_POR_IP;
}

function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

interface CorpoBeta {
  nome?: string;
  email?: string;
  igreja?: string;
  cidade?: string;
  origem?: string;
  /** Honeypot: humanos não preenchem. */
  site?: string;
}

async function inscrever(corpo: CorpoBeta, ip: string): Promise<Response> {
  if (!SERVICE_KEY) return json({ ok: false, erro: "Backend não configurado." }, 503);
  if (excessoDeTentativas(ip)) {
    return json({ ok: false, erro: "Muitas tentativas. Tente novamente em uma hora." }, 429);
  }
  if (corpo.site) return json({ ok: true, duplicado: true }); // honeypot: finge sucesso

  const nome = String(corpo.nome || "").trim().slice(0, 120);
  const email = String(corpo.email || "").trim().toLowerCase().slice(0, 160);
  const igreja = String(corpo.igreja || "").trim().slice(0, 160) || null;
  const cidade = String(corpo.cidade || "").trim().slice(0, 120) || null;
  const origem = String(corpo.origem || "site").slice(0, 40);

  if (nome.length < 2) return json({ ok: false, erro: "Informe seu nome." }, 400);
  if (!EMAIL_VALIDO.test(email)) return json({ ok: false, erro: "Informe um e-mail válido." }, 400);

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const { error } = await supabase.from("beta_inscricoes").insert({
    nome, email, igreja, cidade, origem, status: "lista",
  });

  if (error?.code === "23505") {
    // E-mail já na lista: resposta neutra para não permitir enumeração.
    return json({ ok: true, duplicado: true });
  }
  if (error) {
    erroEvento("beta", "inscrever", error, { origem });
    return json({ ok: false, erro: "Não foi possível registrar agora. Tente novamente." }, 500);
  }

  logEvento("beta", "inscrever", { origem, tem_igreja: Boolean(igreja) });
  return json({ ok: true });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "content-type",
      },
    });
  }
  if (req.method !== "POST") return json({ ok: false, erro: "Método não suportado." }, 405);
  try {
    const corpo = (await req.json().catch(() => ({}))) as CorpoBeta;
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
    return await inscrever(corpo, ip);
  } catch (e) {
    erroEvento("beta", "rota", e);
    return json({ ok: false, erro: "Erro interno." }, 500);
  }
});
