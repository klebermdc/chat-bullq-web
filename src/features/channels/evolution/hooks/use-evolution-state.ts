'use client';

import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSocket } from '@/lib/socket';
import {
  EVOLUTION_SOCKET_EVENTS,
  evolutionService,
  type EvolutionConnectionEvent,
  type EvolutionState,
} from '../evolution.service';

const STATE_STALE_MS = 30_000;

export const evolutionStateKey = (channelId: string) => ['evolution-state', channelId] as const;

/**
 * Status da conexão do número de grupos. Vem do GET /state e é atualizado ao
 * vivo pelo evento `evolution:connection` da sala da organização — quando o
 * celular desconecta, o cartão muda em segundos, sem recarregar a página.
 */
export function useEvolutionState(channelId: string, enabled = true) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: evolutionStateKey(channelId),
    queryFn: () => evolutionService.getState(channelId),
    enabled,
    staleTime: STATE_STALE_MS,
    retry: 1,
  });

  useEffect(() => {
    if (!enabled) return;
    const socket = getSocket();
    const onConnection = (payload: EvolutionConnectionEvent) => {
      if (payload?.channelId !== channelId) return;
      queryClient.setQueryData<EvolutionState>(evolutionStateKey(channelId), (prev) => ({
        ownerLast4: prev?.ownerLast4 ?? null,
        profileName: prev?.profileName ?? null,
        state: payload.state,
      }));
      // Conectou: busca de novo para trazer o final do número e o nome do perfil.
      if (payload.state === 'open') {
        void queryClient.invalidateQueries({ queryKey: evolutionStateKey(channelId) });
      }
    };
    socket.on(EVOLUTION_SOCKET_EVENTS.connection, onConnection);
    return () => {
      socket.off(EVOLUTION_SOCKET_EVENTS.connection, onConnection);
    };
  }, [channelId, enabled, queryClient]);

  return query;
}
