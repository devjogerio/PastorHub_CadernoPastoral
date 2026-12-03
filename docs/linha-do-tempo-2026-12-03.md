# Linha do Tempo (Lifetime) do Projeto — 2026-12-03

Duas visões: **passado** (o que foi construído, com evidência no Git) e **futuro** (projeção semanal das fases F0–F6 até o lançamento). O detalhe de tarefas está em `docs/plano-de-acao-2026-12-03.md`.

---

## 1. Passado — como o projeto chegou aqui

| Período | Marco | Evidência (commits) |
|---|---|---|
| Out/2026 | Fundação: licença, CI, templates, tooling | `0411973`, `0d1adf3`, `e5f9ebf` |
| Out/2026 | React + Android + guias | `12c7f11` |
| Out/2026 | Shells estáticos mobile/tablet/desktop | `68b9bf2` |
| Nov/2026 | IA, RAG, OCR, geração de imagem e versículos | `0b4e4cd` |
| Nov/2026 | Faturamento recorrente, gateways, Pix | `15f11a8` |
| Nov/2026 | Painel admin (18 seções) | `77e83b2` |
| Nov/2026 | Site institucional + proposta | `fc3be92` |
| Nov/2026 | Manuais, roadmap-doc, registro técnico | `074f4f0` |
| Nov/2026 | Pages na raiz, rotação de versículos, contas demo, login Google no admin | `5e2bb28`…`97e7f54` |
| Nov/2026 | Auditoria de segurança (18-11) e análise (21-11): C1–C6 corrigidos | docs + commits da semana |
| Nov/2026 | Versículos no app React, modal de notificações, renomeações institucionais ("Caderno"→"Agenda") | `62bae09`…`9879925` |
| Nov/2026 | Site: menu fixo, roadmap removido, cards/H2 padronizados | `45e0080`, `c095632` |
| Nov–Dez/2026 | Sistema de ícones padronizado (site → interface toda) | `bd66395`, `b57d312`, `58758a2`, `f294d74`, `f0095a6`, `97ea10a` |

**Estado atual (fim do ciclo "demo avançada"):** produto navegável de ponta a ponta, seguro por desenho, documentado, com dívida técnica mapeada.

---

## 2. Ciclo de vida do produto (lifetime)

```
Ideação → Protótipo → MVP demo (hoje) → Beta fechado → Lançamento público → Tração → Equilíbrio
  2026     out/2026      dez/2026        jan–fev/2027      mar/2027          2027        2027/28
```

- **Ideação/Protótipo**: definidos (proposta de investimento, marca, arquitetura).
- **MVP demo**: concluído (duas implementações, painel, site, docs).
- **Beta fechado**: F0–F3 + recrutamento de pastores (jan–fev/2027).
- **Lançamento público**: F4–F5 concluídos + LGPD/monitoramento (F6) — alvo mar/2027.
- **Tração**: metas Ano 1 (8.000 registrados / 600 pagantes / R$ 140 mil).
- **Equilíbrio operacional**: "enxuta" da proposta; hipótese ano 2–3.

---

## 3. Futuro — projeção semanal (início: 2026-12-03)

> Ritmo assumido: 1 pessoa dev em tempo parcial→integral. Datas são alvos ajustáveis; cada fase só fecha com os critérios de "pronto" do roadmap.

| Semana | Datas (2026/27) | Fase | Entregas-chave | Marco de saída |
|---|---|---|---|---|
| S1 | 03–09 dez | F0 | Token `gh` rotacionado; `public/` + ícones PWA; deps fixadas; dark mode React | PWA instalável local |
| S2 | 10–16 dez | F0 | Órfãos React removidos; `escapeHtml` único; `useSermoes` refatorado | CI verde sem órfãos |
| S3 | 17–23 dez | F0 | `admin.js` dividido em módulos; migrations versionadas; `figma-project/` decidido | Dívida F0 zerada |
| S4 | 24–30 dez | F1 | `generate-sermon` real (Edge), integração no React + estático | 1º sermão real |
| S5 | 31 dez–06 jan | F1 | Fair-use por plano, telemetria de custo, retry/estados | Custo/sermão medido |
| S6 | 07–13 jan | F1 | pgvector + ingestão de documentos + busca híbrida | RAG com fontes |
| S7 | 14–20 jan | F1 | OCR assíncrono; guardrails de revisão | F1 fechado |
| S8 | 21–27 jan | F2 | Meta Business, templates, `whatsapp-send` | 1º lembrete real |
| S9 | 28 jan–03 fev | F2 | Webhooks + confirmações no app; log/opt-out | F2 fechado |
| S10 | 04–10 fev | F3 | Captura de áudio + ASR com turnos | Transcrição real em sessão |
| S11 | 11–17 fev | F3 | Sentimentos + relatório + histórico; privacidade/opt-in | F3 fechado |
| S12 | 18–24 fev | — | **Beta fechado**: convites a 20–50 pastores, feedback, correções | Beta rodando |
| S13 | 25 fev–03 mar | F4 | Gateway escolhido + webhooks + ciclo assinaturas | Assinatura sandbox ok |
| S14 | 04–10 mar | F4 | Pix recorrente + bloqueio/desbloqueio server-side | F4 fechado (sandbox) |
| S15 | 11–17 mar | F5 | PWA produção + APK assinado + CI de release | Build distribuído |
| S16 | 18–24 mar | F5/F6 | Play interno→fechado; LGPD/termos; Sentry + alertas | **Lançamento público (alvo)** |
| S17+ | mar/2027 → | F6 | Growth, métricas Ano 1, suporte WhatsApp, iteração | Metas Ano 1 |

### Dependências críticas
- F1 depende de F0 (migrations versionadas, config de ambiente).
- F2/F3 dependem de F1 (infra de Edge e telemetria).
- F4 depende de F2 (identificação do pagador via WhatsApp) e F0 (server-authoritative).
- F5 depende de F0 (ícones PWA) e F4 (preço/checkout real).
- F6 depende de F1–F5 + LGPD + monitoramento.

### buffers
- 2 semanas de folga embutidas entre S11 e S12 (feriados/férias) e possibilidade de esticar S16 em 1 semana sem comprometer o marco de lançamento.
