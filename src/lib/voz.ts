// Ditado por reconhecimento de voz do navegador (Web Speech API).
// Alternativa local ao Whisper para o modo demo (sem Supabase).
// Chrome/Edge suportam; Firefox/Safari têm suporte parcial — falha com aviso.

interface ResultadoVoz {
  isFinal: boolean;
  0: { transcript: string };
  length: number;
}

interface EventoVoz {
  resultIndex: number;
  results: { length: number; [indice: number]: ResultadoVoz };
}

interface ReconhecedorVoz {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((evento: EventoVoz) => void) | null;
  onerror: ((evento: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type ConstrutorVoz = new () => ReconhecedorVoz;

function construtor(): ConstrutorVoz | null {
  const w = window as unknown as {
    SpeechRecognition?: ConstrutorVoz;
    webkitSpeechRecognition?: ConstrutorVoz;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

/** Suporte a ditado no navegador atual. */
export function vozSuportada(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(construtor());
  } catch {
    return false;
  }
}

export interface Ditado {
  /** Encerra o reconhecimento. */
  parar: () => void;
}

export interface OpcoesDitado {
  locale?: string;
  /** Texto final (frase completa) reconhecido. */
  aoFinal: (texto: string) => void;
  /** Rascunho parcial, para feedback em tempo real. */
  aoParcial?: (texto: string) => void;
  aoErro: (mensagem: string) => void;
  aoEncerrar?: () => void;
}

/** Inicia o ditado contínuo; devolve null quando não suportado. */
export function iniciarDitado(opcoes: OpcoesDitado): Ditado | null {
  const Voz = construtor();
  if (!Voz) return null;
  try {
    const reconhecedor = new Voz();
    reconhecedor.lang = opcoes.locale || 'pt-BR';
    reconhecedor.continuous = true;
    reconhecedor.interimResults = true;

    reconhecedor.onresult = (evento) => {
      let rascunho = '';
      for (let i = evento.resultIndex; i < evento.results.length; i += 1) {
        const resultado = evento.results[i];
        const texto = resultado[0]?.transcript || '';
        if (resultado.isFinal) opcoes.aoFinal(texto.trim());
        else rascunho += texto;
      }
      if (rascunho) opcoes.aoParcial?.(rascunho.trim());
    };
    reconhecedor.onerror = (evento) => {
      const mapa: Record<string, string> = {
        'not-allowed': 'Permissão de microfone negada.',
        'service-not-allowed': 'Serviço de voz do navegador bloqueado.',
        'no-speech': 'Nenhuma fala detectada; tente novamente.',
        'audio-capture': 'Nenhum microfone encontrado.',
        network: 'Reconhecimento de voz precisa de internet.',
      };
      opcoes.aoErro(mapa[evento.error] || 'Falha no reconhecimento de voz.');
    };
    reconhecedor.onend = () => opcoes.aoEncerrar?.();

    reconhecedor.start();
    return {
      parar: () => {
        try {
          reconhecedor.stop();
        } catch {
          /* já encerrado */
        }
      },
    };
  } catch (e) {
    opcoes.aoErro(String((e as Error).message || 'Falha ao iniciar o ditado.'));
    return null;
  }
}
