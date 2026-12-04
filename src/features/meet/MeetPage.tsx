import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  History,
  Loader2,
  Lock,
  Mic,
  Printer,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Separator } from '../../components/ui/separator';
import { Switch } from '../../components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { Textarea } from '../../components/ui/textarea';
import { CHAVES, lerJSON, salvarJSON } from '../../lib/armazenamento';
import { sessaoLocal } from '../../lib/meetLocal';
import { isSupabaseConfigured } from '../../lib/supabase';
import {
  analisarMeetTexto,
  excluirMeetSessao,
  listarMeetSessoes,
  meetStatus,
  obterMeetSessao,
  processarMeet,
  type MeetRelatorio,
  type MeetSessao,
  type MeetStatus,
} from '../../lib/supabase/meet';
import { iniciarDitado, vozSuportada, type Ditado } from '../../lib/voz';
import { baixarRelatorioTXT, imprimirRelatorioPDF } from './exportar';

const MAX_GRAVACAO_SEG = 900; // 15 min — mesmo limite da Edge
const MIN_GRAVACAO_SEG = 5;

const ROTULO_FALANTE: Record<string, string> = {
  pastor: 'Pastor',
  membro: 'Membro',
  indefinido: 'Fala',
};

const ESTILO_RISCO: Record<string, string> = {
  baixo: 'bg-emerald-100 text-emerald-800',
  medio: 'bg-amber-100 text-amber-800',
  alto: 'bg-orange-100 text-orange-800',
  critico: 'bg-red-100 text-red-800',
};

function duracao(segundos: number): string {
  const total = Math.max(0, Math.round(Number(segundos) || 0));
  const min = Math.floor(total / 60);
  const seg = total % 60;
  return `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`;
}

function dataCurta(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function escolherMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const opcoes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
  return opcoes.find((tipo) => MediaRecorder.isTypeSupported(tipo)) || '';
}

function blobParaBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => {
      const resultado = String(leitor.result || '');
      resolve(resultado.includes(',') ? resultado.slice(resultado.indexOf(',') + 1) : resultado);
    };
    leitor.onerror = () => reject(new Error('Não foi possível ler o áudio gravado.'));
    leitor.readAsDataURL(blob);
  });
}

function BadgeRisco({ risco }: { risco: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
        ESTILO_RISCO[risco] || ESTILO_RISCO.baixo
      }`}
    >
      {risco}
    </span>
  );
}

function RelatorioCard({
  sessao,
  onExcluir,
}: {
  sessao: MeetSessao;
  onExcluir: (id: string) => void;
}) {
  const r: MeetRelatorio = sessao.relatorio;
  const turnos = Array.isArray(r?.turnos) ? r.turnos : [];
  const lista = (titulo: string, itens?: string[]) =>
    itens?.length ? (
      <div>
        <h4 className="mb-1 text-sm font-semibold text-primary">{titulo}</h4>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {itens.map((item, indice) => (
            <li key={`${titulo}-${indice}`}>{item}</li>
          ))}
        </ul>
      </div>
    ) : null;

  return (
    <Card className="border-line">
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base text-primary">
              {sessao.membro_nome || 'Sessão sem identificação'}
            </CardTitle>
            <CardDescription>
              {dataCurta(sessao.criado_em)} · {duracao(sessao.duracao_seg)} ·{' '}
              {sessao.origem === 'audio' ? 'Áudio' : 'Texto'}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <BadgeRisco risco={r?.risco || sessao.risco} />
            <Badge variant="outline">{r?.sentimento || sessao.sentimento}</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div>
          <h4 className="mb-1 text-sm font-semibold text-primary">Resumo</h4>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {r?.resumo || sessao.resumo || '—'}
          </p>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
            <span>Bem-estar</span>
            <span>{Math.max(0, Math.min(100, Number(r?.score ?? sessao.score ?? 50)))}/100</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-accent transition-all"
              style={{
                width: `${Math.max(0, Math.min(100, Number(r?.score ?? sessao.score ?? 50)))}%`,
              }}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {lista('Picos emocionais', r?.picos)}
          {lista('Orientações pastorais', r?.orientacoes)}
        </div>

        {r?.encaminhamentos?.length ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <h4 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-amber-900">
              <AlertTriangle className="h-4 w-4" /> Encaminhamentos
            </h4>
            <ul className="list-disc space-y-1 pl-5 text-sm text-amber-900">
              {r.encaminhamentos.map((item, indice) => (
                <li key={`enc-${indice}`}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {turnos.length ? (
          <div>
            <h4 className="mb-2 text-sm font-semibold text-primary">
              Transcrição{' '}
              <span className="font-normal text-muted-foreground">
                (diarização aproximada)
              </span>
            </h4>
            <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl bg-soft p-3">
              {turnos.map((turno, indice) => (
                <p key={`turno-${indice}`} className="text-sm leading-relaxed">
                  <span className="font-semibold text-[#3261AB]">
                    {ROTULO_FALANTE[turno.falante] || 'Fala'}:
                  </span>{' '}
                  <span className="text-muted-foreground">{turno.texto}</span>
                </p>
              ))}
            </div>
          </div>
        ) : null}

        <Separator />

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => baixarRelatorioTXT(sessao)}
          >
            <Download className="h-4 w-4" /> TXT
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              try {
                imprimirRelatorioPDF(sessao);
              } catch (erro) {
                toast.error((erro as Error).message);
              }
            }}
          >
            <Printer className="h-4 w-4" /> PDF
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto text-red-600 hover:text-red-700"
            onClick={() => onExcluir(sessao.id)}
          >
            <Trash2 className="h-4 w-4" /> Excluir
          </Button>
        </div>
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Lock className="h-3 w-3" /> Documento confidencial. Retenção até{' '}
          {dataCurta(sessao.expira_em)}.
        </p>
      </CardContent>
    </Card>
  );
}

function lerHistoricoLocal(): MeetSessao[] {
  return lerJSON<MeetSessao[]>(CHAVES.meetLocal, []);
}

function salvarHistoricoLocal(lista: MeetSessao[]): void {
  salvarJSON(
    CHAVES.meetLocal,
    lista.filter((item) => Boolean(item?.id)).slice(0, 20),
  );
}

export function MeetPage() {
  const modoLocal = !isSupabaseConfigured();
  const [status, setStatus] = useState<MeetStatus | null>(null);
  const [carregandoStatus, setCarregandoStatus] = useState(true);
  const [sessoes, setSessoes] = useState<MeetSessao[]>([]);
  const [sessaoAtual, setSessaoAtual] = useState<MeetSessao | null>(null);
  const [consentimento, setConsentimento] = useState(false);
  const [membroNome, setMembroNome] = useState('');
  const [atendimentoId, setAtendimentoId] = useState('');
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');

  const [gravando, setGravando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [audio, setAudio] = useState<{ base64: string; mime: string; duracaoSeg: number } | null>(
    null,
  );
  const [processando, setProcessando] = useState(false);
  const [carregandoSessao, setCarregandoSessao] = useState(false);
  const [ditando, setDitando] = useState(false);
  const [rascunho, setRascunho] = useState('');
  const ditadoRef = useRef<Ditado | null>(null);
  const suporteVoz = useMemo(() => vozSuportada(), []);

  const gravadorRef = useRef<MediaRecorder | null>(null);
  const partesRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const segundosRef = useRef(0);

  const limparTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const pararGravacao = useCallback(() => {
    const gravador = gravadorRef.current;
    if (gravador && gravador.state !== 'inactive') {
      gravador.stop();
    }
    limparTimer();
    setGravando(false);
  }, [limparTimer]);

  const recarregarHistorico = useCallback(async () => {
    if (modoLocal) {
      setSessoes(lerHistoricoLocal());
      return;
    }
    try {
      const resposta = await listarMeetSessoes();
      setSessoes(resposta.sessoes || []);
    } catch {
      /* histórico é opcional: falha silenciosa mantém a tela utilizável */
    }
  }, [modoLocal]);

  useEffect(() => {
    let ativo = true;
    if (modoLocal) {
      setStatus({
        ok: true,
        configurado: true,
        plano: 'demo (local)',
        limite: 5,
        usadas: 0,
        restantes: 5,
        retencaoDias: 90,
      });
      setCarregandoStatus(false);
      return;
    }
    meetStatus()
      .then((resposta) => {
        if (ativo) setStatus(resposta);
      })
      .catch((e) => {
        if (!ativo) return;
        const mensagem = (e as Error).message;
        if (/não configurado/i.test(mensagem)) {
          setStatus({
            ok: false,
            configurado: false,
            plano: 'offline',
            limite: 0,
            usadas: 0,
            restantes: 0,
            retencaoDias: 90,
          });
        } else {
          setErro(mensagem);
        }
      })
      .finally(() => {
        if (ativo) setCarregandoStatus(false);
      });
    recarregarHistorico();
    return () => {
      ativo = false;
    };
  }, [recarregarHistorico]);

  const pararDitado = useCallback(() => {
    ditadoRef.current?.parar();
    ditadoRef.current = null;
    setDitando(false);
    setRascunho('');
  }, []);

  const alternarDitado = () => {
    if (ditando) {
      pararDitado();
      return;
    }
    setErro('');
    const ditado = iniciarDitado({
      aoFinal: (textoFinal) =>
        setTexto((atual) => `${atual ? `${atual} ` : ''}${textoFinal}`.trim()),
      aoParcial: setRascunho,
      aoErro: (mensagem) => setErro(mensagem),
      aoEncerrar: () => {
        setDitando(false);
        setRascunho('');
      },
    });
    if (!ditado) {
      setErro('Seu navegador não suporta ditado por voz. Cole a transcrição manualmente.');
      return;
    }
    ditadoRef.current = ditado;
    setDitando(true);
  };

  // Encerra microfone/timer/ditado se a tela for desmontada durante a gravação.
  useEffect(() => {
    return () => {
      limparTimer();
      ditadoRef.current?.parar();
      ditadoRef.current = null;
      const gravador = gravadorRef.current;
      if (gravador && gravador.state !== 'inactive') gravador.stop();
      gravador?.stream.getTracks().forEach((track) => track.stop());
    };
  }, [limparTimer]);

  const iniciarGravacao = async () => {
    setErro('');
    if (!consentimento) {
      setErro('Confirme o consentimento do membro antes de gravar.');
      return;
    }
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErro('Seu navegador não suporta gravação de áudio. Use o modo texto.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = escolherMime();
      const gravador = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      partesRef.current = [];
      gravadorRef.current = gravador;

      gravador.ondataavailable = (evento) => {
        if (evento.data.size > 0) partesRef.current.push(evento.data);
      };
      gravador.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(partesRef.current, { type: gravador.mimeType || mime || 'audio/webm' });
        partesRef.current = [];
        if (blob.size === 0) {
          setErro('Nenhum áudio foi capturado. Tente novamente.');
          return;
        }
        try {
          const base64 = await blobParaBase64(blob);
          setAudio({
            base64,
            mime: blob.type || 'audio/webm',
            duracaoSeg: Math.max(1, segundosRef.current),
          });
        } catch (e) {
          setErro((e as Error).message);
        }
      };

      segundosRef.current = 0;
      setSegundos(0);
      setAudio(null);
      gravador.start(1000);
      setGravando(true);

      limparTimer();
      timerRef.current = window.setInterval(() => {
        segundosRef.current += 1;
        setSegundos(segundosRef.current);
        if (segundosRef.current >= MAX_GRAVACAO_SEG) {
          pararGravacao();
          toast.info('Limite de 15 minutos atingido; gravação encerrada.');
        }
      }, 1000);
    } catch (e) {
      setErro(
        (e as Error).name === 'NotAllowedError'
          ? 'Permissão de microfone negada. Autorize o acesso e tente novamente.'
          : 'Não foi possível acessar o microfone.',
      );
    }
  };

  const processarAudio = async () => {
    if (!audio) return;
    if (!consentimento) {
      setErro('Confirme o consentimento do membro antes de analisar.');
      return;
    }
    setErro('');
    setProcessando(true);
    try {
      const resposta = await processarMeet({
        audioBase64: audio.base64,
        mimeType: audio.mime,
        duracaoSeg: audio.duracaoSeg,
        consentimento: true,
        membroNome: membroNome.trim() || undefined,
        atendimentoId: atendimentoId.trim() || undefined,
      });
      if (resposta.sessao) {
        setSessaoAtual(resposta.sessao);
        setAudio(null);
        setConsentimento(false);
        if (resposta.uso) setStatus((atual) => (atual ? { ...atual, ...resposta.uso } : atual));
        toast.success('Sessão transcrita e analisada.');
        recarregarHistorico();
      }
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setProcessando(false);
    }
  };

  const processarTexto = async () => {
    if (!consentimento) {
      setErro('Confirme o consentimento do membro antes de analisar.');
      return;
    }
    if (texto.trim().length < 40) {
      setErro('Cole uma transcrição com pelo menos 40 caracteres.');
      return;
    }
    setErro('');
    setProcessando(true);
    try {
      if (modoLocal) {
        const sessao = sessaoLocal(texto.trim(), {
          membro: membroNome.trim() || undefined,
          origem: 'texto',
        }) as unknown as MeetSessao;
        setSessaoAtual(sessao);
        setSessoes((atuais) => {
          const lista = [sessao, ...atuais.filter((item) => item.id !== sessao.id)].slice(0, 20);
          salvarHistoricoLocal(lista);
          return lista;
        });
        setTexto('');
        setRascunho('');
        setConsentimento(false);
        setStatus((atual) =>
          atual
            ? {
              ...atual,
              usadas: (atual.usadas || 0) + 1,
              restantes: Math.max(0, (atual.restantes || 0) - 1),
            }
            : atual,
        );
        toast.success('Análise local concluída.');
        return;
      }
      const resposta = await analisarMeetTexto({
        transcricao: texto.trim(),
        consentimento: true,
        membroNome: membroNome.trim() || undefined,
        atendimentoId: atendimentoId.trim() || undefined,
      });
      if (resposta.sessao) {
        setSessaoAtual(resposta.sessao);
        setTexto('');
        setConsentimento(false);
        if (resposta.uso) setStatus((atual) => (atual ? { ...atual, ...resposta.uso } : atual));
        toast.success('Transcrição analisada.');
        recarregarHistorico();
      }
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setProcessando(false);
    }
  };

  const abrirSessao = async (id: string) => {
    if (modoLocal) {
      const encontrada = lerHistoricoLocal().find((item) => item.id === id);
      if (encontrada) setSessaoAtual(encontrada);
      return;
    }
    setCarregandoSessao(true);
    try {
      const resposta = await obterMeetSessao(id);
      if (resposta.sessao) setSessaoAtual(resposta.sessao);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCarregandoSessao(false);
    }
  };

  const excluirSessao = async (id: string) => {
    if (!window.confirm('Excluir esta sessão definitivamente? A ação não pode ser desfeita.')) {
      return;
    }
    if (modoLocal) {
      const lista = lerHistoricoLocal().filter((item) => item.id !== id);
      salvarHistoricoLocal(lista);
      setSessoes(lista);
      if (sessaoAtual?.id === id) setSessaoAtual(null);
      toast.success('Sessão excluída.');
      return;
    }
    try {
      await excluirMeetSessao(id);
      if (sessaoAtual?.id === id) setSessaoAtual(null);
      setSessoes((atuais) => atuais.filter((item) => item.id !== id));
      toast.success('Sessão excluída.');
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const semAcesso = Boolean(status?.configurado && status.restantes <= 0);
  const iaIndisponivel = Boolean(status && !status.configurado);

  return (
    <div className="space-y-5 px-4 py-5 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold text-primary">
            <Sparkles className="h-5 w-5 text-accent" /> Meet AI
          </h2>
          <p className="text-sm text-muted-foreground">
            Transcrição e relatório confidencial das sessões de aconselhamento.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {status && (
            <Badge variant="outline">
              {status.usadas}/{status.limite || 0} hoje · plano {status.plano}
            </Badge>
          )}
          {status?.configurado ? (
            <Badge className="bg-emerald-100 text-emerald-800">
              {modoLocal ? 'Modo demo local' : 'IA conectada'}
            </Badge>
          ) : (
            <Badge className="bg-amber-100 text-amber-800">IA não configurada</Badge>
          )}
        </div>
      </header>

      {modoLocal && (
        <div className="flex items-start gap-2 rounded-xl border border-[#3261AB]/30 bg-[#3261AB]/10 p-3 text-sm text-[#3261AB]">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>Modo demo (sem servidor):</strong> a análise acontece no seu
            dispositivo e o histórico fica salvo neste navegador. Para
            transcrição de áudio com IA e relatórios persistentes, configure o
            Supabase. Use o <strong>ditado do navegador</strong> na aba Texto.
          </p>
        </div>
      )}

      {(iaIndisponivel || semAcesso) && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            {iaIndisponivel
              ? 'O servidor ainda não tem OPENAI_API_KEY configurada. O histórico continua acessível.'
              : 'Limite diário do Meet AI atingido. O histórico continua acessível.'}
          </p>
        </div>
      )}

      {erro && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{erro}</p>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Card className="border-line">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base text-primary">
                <ShieldCheck className="h-4 w-4 text-accent" /> Consentimento e privacidade
              </CardTitle>
              <CardDescription>
                A gravação só é aceita com opt-in explícito. O áudio não é armazenado; ficam
                apenas a transcrição e o relatório, com retenção configurável.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-start justify-between gap-3 rounded-xl bg-soft p-3">
                <div className="flex items-start gap-2">
                  <Lock className="mt-0.5 h-4 w-4 text-[#3261AB]" />
                  <div>
                    <p className="text-sm font-medium text-primary">
                      O membro autorizou a gravação e a análise?
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Registre o consentimento por sessão (LGPD). Você pode excluir tudo depois.
                    </p>
                  </div>
                </div>
                <Switch
                  checked={consentimento}
                  onCheckedChange={setConsentimento}
                  aria-label="Registrar consentimento do membro"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="meet-membro">Membro (opcional)</Label>
                  <Input
                    id="meet-membro"
                    value={membroNome}
                    onChange={(evento) => setMembroNome(evento.target.value)}
                    placeholder="Nome ou iniciais"
                    maxLength={120}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="meet-atendimento">Atendimento (opcional)</Label>
                  <Input
                    id="meet-atendimento"
                    value={atendimentoId}
                    onChange={(evento) => setAtendimentoId(evento.target.value)}
                    placeholder="ID do atendimento"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-line">
            <CardContent className="pt-6">
              <Tabs defaultValue="audio">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="audio">
                    <Mic className="mr-1.5 h-4 w-4" /> Gravar áudio
                  </TabsTrigger>
                  <TabsTrigger value="texto">
                    <FileText className="mr-1.5 h-4 w-4" /> Colar transcrição
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="audio" className="mt-4 space-y-4">
                  <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-soft p-6">
                    <div
                      className={`flex h-16 w-16 items-center justify-center rounded-full ${
                        gravando ? 'animate-pulse bg-red-100 text-red-600' : 'bg-primary text-white'
                      }`}
                    >
                      {gravando ? <Square className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
                    </div>
                    <p className="text-2xl font-semibold tabular-nums text-primary">
                      {duracao(segundos)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {gravando
                        ? 'Gravando… fale normalmente.'
                        : audio
                          ? 'Gravação pronta para análise.'
                          : `Até ${MAX_GRAVACAO_SEG / 60} minutos por sessão.`}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {!gravando ? (
                        <Button
                          type="button"
                          onClick={iniciarGravacao}
                          disabled={processando || semAcesso || modoLocal}
                          title={modoLocal ? 'No modo demo, use o ditado na aba Texto.' : undefined}
                          className="bg-accent text-primary hover:bg-accent/90"
                        >
                          <Mic className="h-4 w-4" /> Iniciar gravação
                        </Button>
                      ) : (
                        <Button type="button" variant="destructive" onClick={pararGravacao}>
                          <Square className="h-4 w-4" /> Parar
                        </Button>
                      )}
                      {audio && !gravando && (
                        <>
                          <Button
                            type="button"
                            onClick={processarAudio}
                            disabled={processando || semAcesso || modoLocal || iaIndisponivel}
                            title={modoLocal ? 'Transcrição de áudio exige servidor (Whisper).' : undefined}
                          >
                            {processando ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Upload className="h-4 w-4" />
                            )}
                            {processando ? 'Analisando…' : 'Transcrever e analisar'}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => {
                              setAudio(null);
                              setSegundos(0);
                            }}
                            disabled={processando}
                          >
                            Descartar
                          </Button>
                        </>
                      )}
                    </div>
                    {audio && (
                      <p className="flex items-center gap-1 text-xs text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Áudio capturado (
                        {duracao(audio.duracaoSeg)}).
                      </p>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Dica: grave em local silencioso e a uma distância curta do microfone. A
                    diarização (quem falou) é aproximada.
                  </p>
                </TabsContent>

                <TabsContent value="texto" className="mt-4 space-y-3">
                  {suporteVoz && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant={ditando ? 'destructive' : 'outline'}
                        size="sm"
                        onClick={alternarDitado}
                        aria-pressed={ditando}
                      >
                        {ditando ? (
                          <Square className="h-4 w-4" />
                        ) : (
                          <Mic className="h-4 w-4" />
                        )}
                        {ditando ? 'Parar ditado' : 'Ditado (navegador)'}
                      </Button>
                      <span className="text-[11px] text-muted-foreground">
                        Reconhecimento de voz do próprio navegador (pt-BR).
                      </span>
                      {rascunho && (
                        <span className="w-full text-xs italic text-muted-foreground" aria-live="polite">
                          …{rascunho}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="meet-texto">Transcrição da sessão</Label>
                    <Textarea
                      id="meet-texto"
                      value={texto}
                      onChange={(evento) => setTexto(evento.target.value)}
                      rows={8}
                      maxLength={24000}
                      placeholder="Cole aqui a transcrição ou as anotações da conversa…"
                    />
                    <p className="text-right text-[11px] text-muted-foreground">
                      {texto.length}/24000
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={processarTexto}
                    disabled={
                      processando ||
                      semAcesso ||
                      (!modoLocal && iaIndisponivel) ||
                      texto.trim().length < 40
                    }
                  >
                    {processando ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    {processando
                      ? 'Analisando…'
                      : modoLocal
                        ? 'Analisar localmente'
                        : 'Analisar transcrição'}
                  </Button>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {carregandoSessao && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando sessão…
            </p>
          )}
          {sessaoAtual && (
            <RelatorioCard sessao={sessaoAtual} onExcluir={excluirSessao} />
          )}
        </div>

        <aside className="space-y-3">
          <Card className="border-line">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm text-primary">
                <History className="h-4 w-4" /> Histórico de cuidado
              </CardTitle>
              <CardDescription>
                Sessões dentro da retenção. Toque para abrir o relatório.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {carregandoStatus ? (
                <p className="text-sm text-muted-foreground">Carregando…</p>
              ) : sessoes.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma sessão salva ainda.
                </p>
              ) : (
                sessoes.map((sessao) => (
                  <button
                    key={sessao.id}
                    type="button"
                    onClick={() => abrirSessao(sessao.id)}
                    className="w-full rounded-xl border border-line p-3 text-left transition-colors hover:border-accent hover:bg-soft"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-medium text-primary">
                        <User className="h-3.5 w-3.5" />
                        {sessao.membro_nome || 'Sem identificação'}
                      </span>
                      <BadgeRisco risco={sessao.risco} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {sessao.resumo || 'Sem resumo.'}
                    </p>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Clock className="h-3 w-3" /> {dataCurta(sessao.criado_em)} ·{' '}
                      {duracao(sessao.duracao_seg)}
                    </p>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          <div className="rounded-xl border border-line bg-soft p-3 text-[11px] text-muted-foreground">
            <p className="mb-1 font-semibold text-primary">Privacidade</p>
            <p>
              O áudio é processado e descartado. Transcrição e relatório ficam no seu
              tenant, com retenção de 90 dias por padrão. A IA não substitui avaliação
              profissional.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
