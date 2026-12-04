import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '../ui/button';
import { CHAVES, lerJSON, salvarJSON } from '../../lib/armazenamento';

interface EventoInstalacao extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Camada PWA: toast de atualização do service worker (registerType 'prompt')
 * e banner de instalação (beforeinstallprompt). Sem This, o update do SW
 * recarregaria a página sem avisar o pastor.
 */
export function AtualizacaoPwa() {
  const {
    needRefresh: [precisaAtualizar],
    updateServiceWorker,
  } = useRegisterSW();

  const [eventoInstalacao, setEventoInstalacao] = useState<EventoInstalacao | null>(null);
  const [instalacaoRecusada, setInstalacaoRecusada] = useState(() =>
    lerJSON<boolean>(CHAVES.instalarPwa, false),
  );
  const notificou = useRef(false);

  useEffect(() => {
    const capturar = (evento: Event) => {
      evento.preventDefault();
      setEventoInstalacao(evento as EventoInstalacao);
    };
    window.addEventListener('beforeinstallprompt', capturar);
    return () => window.removeEventListener('beforeinstallprompt', capturar);
  }, []);

  useEffect(() => {
    if (!precisaAtualizar || notificou.current) return;
    notificou.current = true;
    toast.info('Nova versão disponível do PastorHub.', {
      description: 'Clique em Atualizar para aplicar as melhorias.',
      duration: 15_000,
      action: {
        label: 'Atualizar',
        onClick: () => updateServiceWorker(true),
      },
    });
  }, [precisaAtualizar, updateServiceWorker]);

  const dispensarInstalacao = useCallback(() => {
    setInstalacaoRecusada(true);
    salvarJSON(CHAVES.instalarPwa, true);
  }, []);

  const instalar = useCallback(async () => {
    if (!eventoInstalacao) return;
    try {
      await eventoInstalacao.prompt();
      const escolha = await eventoInstalacao.userChoice;
      if (escolha.outcome === 'accepted') toast.success('PastorHub instalado!');
    } catch {
      /* o navegador pode recusar o prompt fora do contexto de usuário */
    }
    setEventoInstalacao(null);
  }, [eventoInstalacao]);

  if (eventoInstalacao && !instalacaoRecusada) {
    return (
      <div
        role="region"
        aria-label="Instalar aplicativo"
        className="fixed bottom-4 right-4 z-50 flex max-w-xs items-start gap-2 rounded-xl border border-line bg-white p-3 shadow-lg"
      >
        <Download className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-primary">Instalar PastorHub</p>
          <p className="text-xs text-muted-foreground">
            Adicione à tela inicial para usar offline.
          </p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" className="bg-accent text-primary hover:bg-accent/90" onClick={instalar}>
              Instalar
            </Button>
            <Button size="sm" variant="ghost" onClick={dispensarInstalacao}>
              Agora não
            </Button>
          </div>
        </div>
        <button
          type="button"
          onClick={dispensarInstalacao}
          aria-label="Dispensar aviso de instalação"
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (precisaAtualizar) {
    return (
      <div
        role="alert"
        className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl border border-line bg-primary p-3 text-white shadow-lg"
      >
        <RefreshCw className="h-4 w-4 text-accent" />
        <span className="text-sm">Nova versão disponível.</span>
        <Button
          size="sm"
          className="bg-accent text-primary hover:bg-accent/90"
          onClick={() => updateServiceWorker(true)}
        >
          Atualizar
        </Button>
      </div>
    );
  }

  return null;
}
