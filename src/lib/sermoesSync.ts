import { SupabaseService } from './supabaseService';
import { OfflineStorage } from './offlineStorage';
import type { Sermon } from '../types';

/**
 * Persistência de sermões (fonte única para o hook useSermoes).
 * Separa as regras de online/offline e a fila de sincronização da UI.
 */
export type AcaoSync = {
  id: string;
  type: 'create' | 'update' | 'delete';
  data: unknown;
};

/** Cria o sermão com id local (offline-first). */
export function novoSermaoLocal(sermon: Omit<Sermon, 'id'>): Sermon {
  return { ...sermon, id: Date.now().toString() } as Sermon;
}

export const SermoesRepo = {
  /** Cria no Supabase (online) ou localmente com entrada na fila de sync. */
  async criar(sermon: Omit<Sermon, 'id'>, online: boolean): Promise<Sermon> {
    if (online) {
      const novo = await SupabaseService.createSermao(sermon);
      OfflineStorage.addSermao(novo);
      return novo;
    }
    const novo = novoSermaoLocal(sermon);
    OfflineStorage.addSermao(novo);
    OfflineStorage.addToSyncQueue({ id: novo.id, type: 'create', data: novo });
    return novo;
  },

  /** Atualiza no Supabase (online) ou localmente com entrada na fila. */
  async atualizar(
    id: string,
    updates: Partial<Sermon>,
    online: boolean
  ): Promise<Sermon | undefined> {
    if (online) {
      const atualizado = await SupabaseService.updateSermao(id, updates);
      OfflineStorage.updateSermao(id, updates);
      return atualizado;
    }
    OfflineStorage.updateSermao(id, updates);
    OfflineStorage.addToSyncQueue({ id, type: 'update', data: updates });
    return undefined;
  },

  /** Exclui no Supabase (online) ou localmente com entrada na fila. */
  async deletar(id: string, online: boolean): Promise<void> {
    if (online) await SupabaseService.deleteSermao(id);
    OfflineStorage.deleteSermao(id);
    if (!online) {
      OfflineStorage.addToSyncQueue({ id, type: 'delete', data: null });
    }
  },

  /**
   * Processa a fila offline contra o Supabase.
   * Remove cada ação sincronizada individualmente para não reprocessar
   * tudo em caso de falha parcial. Retorna a quantidade processada.
   */
  async processarFila(): Promise<number> {
    const fila = OfflineStorage.getSyncQueue() as AcaoSync[];
    for (const acao of fila) {
      switch (acao.type) {
        case 'create':
          await SupabaseService.createSermao(acao.data as Omit<Sermon, 'id'>);
          break;
        case 'update':
          await SupabaseService.updateSermao(
            acao.id,
            acao.data as Partial<Sermon>
          );
          break;
        case 'delete':
          await SupabaseService.deleteSermao(acao.id);
          break;
      }
      OfflineStorage.removeFromSyncQueue(acao.id);
    }
    OfflineStorage.clearSyncQueue();
    OfflineStorage.setLastSync();
    return fila.length;
  },
};
