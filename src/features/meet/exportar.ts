import { escapeHtml } from "../../lib/sanitize";
import type { MeetSessao, MeetTurno } from "../../lib/supabase/meet";

const ROTULO_FALANTE: Record<MeetTurno["falante"], string> = {
  pastor: "Pastor",
  membro: "Membro",
  indefinido: "Fala",
};

function dataBR(iso: string): string {
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

function duracao(segundos: number): string {
  const total = Math.max(0, Math.round(Number(segundos) || 0));
  const min = Math.floor(total / 60);
  const seg = total % 60;
  return min ? `${min} min ${seg ? `${seg} s` : ""}`.trim() : `${seg} s`;
}

function relatorioDe(sessao: MeetSessao) {
  return sessao.relatorio || ({} as MeetSessao["relatorio"]);
}

/** Texto puro do relatório para download .txt. */
export function relatorioMeetTexto(sessao: MeetSessao): string {
  const r = relatorioDe(sessao);
  const turnos = Array.isArray(r.turnos) ? r.turnos : [];
  const lista = (titulo: string, itens?: string[]) =>
    itens?.length ? `\n${titulo}\n${itens.map((i) => `- ${i}`).join("\n")}\n` : "";

  return [
    "═══════════════════════════════════════════════════",
    "        MEET AI · RELATÓRIO CONFIDENCIAL",
    "═══════════════════════════════════════════════════",
    "",
    `Membro: ${sessao.membro_nome || "Não informado"}`,
    `Data: ${dataBR(sessao.criado_em)}`,
    `Duração: ${duracao(sessao.duracao_seg)}`,
    `Sentimento: ${r.sentimento || sessao.sentimento || "Indefinido"}`,
    `Bem-estar (0–100): ${r.score ?? sessao.score ?? 50}`,
    `Risco: ${(r.risco || sessao.risco || "baixo").toUpperCase()}`,
    "",
    "RESUMO",
    r.resumo || sessao.resumo || "—",
    lista("PICOS EMOCIONAIS", r.picos),
    lista("ORIENTAÇÕES PASTORAIS", r.orientacoes),
    lista("ENCAMINHAMENTOS", r.encaminhamentos),
    turnos.length
      ? `\nTRANSCRIÇÃO (diarização aproximada)\n${turnos
          .map((t) => `${ROTULO_FALANTE[t.falante] || "Fala"}: ${t.texto}`)
          .join("\n")}\n`
      : "",
    "",
    "───────────────────────────────────────────────────",
    "Documento confidencial. Uso exclusivo do cuidado pastoral.",
    "Não substitui avaliação médica ou psicológica.",
    `Expira em: ${dataBR(sessao.expira_em)}`,
    "Gerado pelo PastorHub · Meet AI",
    "═══════════════════════════════════════════════════",
  ]
    .filter((linha) => linha !== undefined)
    .join("\n")
    .trim();
}

/** HTML A4 autocontido para impressão/PDF (sem scripts). */
export function relatorioMeetHtml(sessao: MeetSessao): string {
  const r = relatorioDe(sessao);
  const turnos = Array.isArray(r.turnos) ? r.turnos : [];
  const blocos = (titulo: string, itens?: string[]) =>
    itens?.length
      ? `<h2>${escapeHtml(titulo)}</h2><ul>${itens
          .map((item) => `<li>${escapeHtml(item)}</li>`)
          .join("")}</ul>`
      : "";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Meet AI · ${escapeHtml(sessao.membro_nome || "Sessão")}</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "Segoe UI", system-ui, -apple-system, Roboto, sans-serif; color: #16202b; line-height: 1.55; font-size: 11pt; }
  header { border-bottom: 3px solid #002645; padding-bottom: 12px; margin-bottom: 18px; }
  .marca { color: #95C121; font-weight: 700; text-transform: uppercase; letter-spacing: .14em; font-size: 9pt; }
  h1 { color: #002645; font-size: 20pt; margin: 4px 0; }
  .meta { color: #64748b; font-size: 9.5pt; }
  .risco { display: inline-block; margin-top: 8px; padding: 3px 10px; border-radius: 999px; font-size: 9pt; font-weight: 700; text-transform: uppercase; }
  .risco.baixo { background: #dcfce7; color: #166534; }
  .risco.medio { background: #fef3c7; color: #92400e; }
  .risco.alto { background: #ffedd5; color: #9a3412; }
  .risco.critico { background: #fee2e2; color: #991b1b; }
  h2 { color: #002645; font-size: 12pt; margin: 18px 0 6px; page-break-after: avoid; }
  p, li { text-align: justify; }
  ul { margin: 4px 0 0 18px; }
  li { margin-bottom: 3px; }
  .score { display: flex; align-items: center; gap: 10px; margin-top: 6px; }
  .barra { flex: 1; height: 8px; background: #e5eaf0; border-radius: 999px; overflow: hidden; }
  .barra span { display: block; height: 100%; background: #95C121; }
  .turno { margin: 6px 0; }
  .turno b { color: #3261AB; }
  footer { margin-top: 26px; padding-top: 10px; border-top: 1px solid #e5eaf0; color: #64748b; font-size: 8.5pt; }
</style>
</head>
<body>
<header>
  <div class="marca">PastorHub · Meet AI</div>
  <h1>Relatório de aconselhamento</h1>
  <div class="meta">
    ${escapeHtml(sessao.membro_nome || "Membro não informado")} ·
    ${escapeHtml(dataBR(sessao.criado_em))} ·
    ${escapeHtml(duracao(sessao.duracao_seg))}
  </div>
  <span class="risco ${escapeHtml(r.risco || sessao.risco || "baixo")}">Risco ${escapeHtml(r.risco || sessao.risco || "baixo")}</span>
</header>

<h2>Resumo</h2>
<p>${escapeHtml(r.resumo || sessao.resumo || "—")}</p>

<h2>Sentimento e bem-estar</h2>
<p><strong>${escapeHtml(r.sentimento || sessao.sentimento || "Indefinido")}</strong></p>
<div class="score"><span>0</span><div class="barra"><span style="width:${Math.max(0, Math.min(100, Number(r.score ?? sessao.score ?? 50)))}%"></span></div><span>100</span></div>

${blocos("Picos emocionais", r.picos)}
${blocos("Orientações pastorais", r.orientacoes)}
${blocos("Encaminhamentos", r.encaminhamentos)}

${turnos.length ? `<h2>Transcrição</h2><p class="meta">Diarização aproximada.</p>${turnos
  .map(
    (t) =>
      `<p class="turno"><b>${escapeHtml(ROTULO_FALANTE[t.falante] || "Fala")}:</b> ${escapeHtml(t.texto)}</p>`,
  )
  .join("")}` : ""}

<footer>
  Documento confidencial de uso exclusivo do cuidado pastoral. Não substitui avaliação médica ou psicológica.<br />
  Retenção até ${escapeHtml(dataBR(sessao.expira_em))} · Gerado pelo PastorHub.
</footer>
</body>
</html>`;
}

/** Baixa o relatório como .txt. */
export function baixarRelatorioTXT(sessao: MeetSessao): void {
  const blob = new Blob([relatorioMeetTexto(sessao)], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const nome = (sessao.membro_nome || "sessao").replace(/[^a-z0-9]+/gi, "_");
  link.href = url;
  link.download = `meet_${nome}_${sessao.criado_em.slice(0, 10)}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Abre a janela de impressão (o usuário salva como PDF). */
export function imprimirRelatorioPDF(sessao: MeetSessao): void {
  const janela = window.open("", "_blank");
  if (!janela) throw new Error("Não foi possível abrir a janela de impressão.");
  try {
    janela.opener = null;
  } catch {
    /* alguns navegadores bloqueiam a atribuição */
  }
  janela.document.open();
  janela.document.write(relatorioMeetHtml(sessao));
  janela.document.close();
  const imprimir = () => {
    try {
      janela.focus();
      janela.print();
    } catch {
      /* o usuário ainda pode imprimir manualmente */
    }
  };
  janela.addEventListener("load", imprimir, { once: true });
  window.setTimeout(imprimir, 350);
}
