# Meet AI — aconselhamento com transcrição e relatório

Implementação real do Conselho/Meet AI no app React (`src/`). O app estático
continua com a demonstração do painel; a feature de produto vive no React/PWA.

## Fluxo

1. O pastor registra o **consentimento do membro** (opt-in por sessão, LGPD).
2. Grava o áudio com `getUserMedia` + `MediaRecorder` (até 15 min) **ou** cola
   uma transcrição.
3. O cliente envia o áudio em base64 para a Edge `meet-ai`.
4. A Edge transcreve com **Whisper** (`whisper-1`, pt-BR), analisa com
   `gpt-4o-mini` (JSON estruturado) e aplica o **piso de segurança** por
   palavras-chave.
5. A sessão é persistida em `meet_sessoes` (transcrição + relatório). O áudio
   **não** é armazenado.
6. O pastor revisa, exporta em **TXT/PDF** e pode excluir a sessão a qualquer
   momento.

## Componentes

| Camada | Arquivo |
| --- | --- |
| Migração | `supabase/migrations/0005_meet_ai.sql` |
| Edge | `src/supabase/functions/meet-ai/index.ts` |
| Domínio puro | `src/supabase/functions/_shared/meet.ts` (+ testes) |
| Cliente React | `src/lib/supabase/meet.ts` |
| Tela | `src/features/meet/MeetPage.tsx` (rota `#/meet`) |
| Exportação | `src/features/meet/exportar.ts` |

## Ações da Edge

Todas exigem JWT do Supabase Auth (nunca service role no cliente).

| `acao` | Corpo | Retorno |
| --- | --- | --- |
| `status` | — | plano, limite, usadas, restantes, `configurado`, retenção |
| `processar` | `audioBase64`, `mimeType`, `duracaoSeg`, `consentimento: true`, `membroNome?`, `atendimentoId?`, `retencaoDias?` | sessão + relatório |
| `analisar` | `transcricao`, `consentimento: true`, `membroNome?`, `atendimentoId?` | sessão + relatório |
| `listar` | — | últimas 50 sessões dentro da retenção |
| `obter` | `id` | sessão completa |
| `excluir` | `id` | exclusão definitiva |

## Fair-use e custos

- `offline`: 0 sessões · `premium`: 2/dia · `igreja`: 5/dia (contagem em
  `meet_sessoes` do dia, fuso de São Paulo).
- Custo estimado: Whisper US$ 0,006/min + tokens do `gpt-4o-mini`, convertido
  para BRL em `custo_brl`. Uma sessão de 10 min custa ≈ R$ 0,33 + análise
  (centavos).
- Limites de entrada: 5 s–15 min, ~10 MB de áudio, transcrição de 40–24.000
  caracteres.

## Segurança e LGPD

- `consentimento: true` é obrigatório na Edge **e** no banco
  (`CHECK (consentimento)`); sem opt-in a linha é recusada.
- O áudio é processado em memória e descartado; só transcrição/relatório ficam.
- Retenção padrão de **90 dias** (`expira_em`), configurável de 1 a 3650 dias.
  `listar` ignora sessões expiradas e `excluir` apaga de verdade.
- Risco é elevado por palavras-chave críticas mesmo se o modelo subestimar;
  em risco alto/crítico a Edge acrescenta encaminhamentos de segurança
  (liderança, CVV 188, SAMU 192).
- O relatório é confidencial, sem diagnóstico médico/psicológico, e a tela
  avisa que não substitui avaliação profissional.
- A Edge também valida que `atendimentoId` pertence ao usuário autenticado.

## Setup (manual)

```bash
supabase db push                                  # aplica 0001 → 0005
supabase secrets set OPENAI_API_KEY=sk-... ALLOWED_ORIGIN=https://seu-dominio
supabase functions deploy meet-ai
```

O `OPENAI_API_KEY` é o mesmo usado por `generate-sermon`/RAG. Sem a chave, a
tela mostra "IA não configurada" e o histórico continua acessível.

## Retenção automática (opcional)

Descomente o bloco no fim de `0005_meet_ai.sql` para agendar a limpeza diária
com `pg_cron`:

```sql
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('meet-retencao', '10 3 * * *', $$
  DELETE FROM public.meet_sessoes WHERE expira_em < NOW();
$$);
```

## Teste manual

1. Entre com plano `premium` ou `igreja` (o `offline` é bloqueado por fair-use).
2. Marque o consentimento e grave 10–30 s de áudio; confira a transcrição.
3. Abra o relatório, exporte TXT e PDF.
4. Recarregue o app e abra a sessão pelo histórico.
5. Exclua a sessão e confirme que ela sumiu do histórico.
6. Repita sem consentimento: a Edge deve recusar com HTTP 400.

## Modo demo (sem Supabase)

Sem `VITE_SUPABASE_URL` o Meet AI do app React entra em **modo local**:

- A aba Texto ganha o botão **“Ditado (navegador)”** — reconhecimento de voz
  pt-BR da própria Web Speech API (Chrome/Edge), sem servidor.
- **“Analisar localmente”** roda heurísticas no dispositivo
  (`src/lib/meetLocal.ts`): sentimento, score, picos, orientações e
  encaminhamentos com CVV em risco alto/crítico — o mesmo piso de segurança
  da Edge.
- Histórico salvo em `localStorage` (máx. 20 sessões, exclusão pelo pastor).
- A gravação de áudio para transcrever com Whisper permanece desabilitada
  (exige servidor); no estático, a página **`meet-ia.html`** expõe a mesma
  demo em HTML puro (`js/meet-ia.js`).

## Limitações conhecidas

- A diarização (quem falou) é **aproximada**, inferida pelo modelo a partir do
  texto; não há separação acústica de falantes.
- O áudio é enviado em uma única requisição (base64); sessões longas dependem
  de boa conexão. O limite de 15 min mantém o payload abaixo de ~10 MB.
- A análise usa `gpt-4o-mini`; revisão humana do pastor é obrigatória.
- O app estático ainda exibe o Meet AI de demonstração (sem áudio real).
