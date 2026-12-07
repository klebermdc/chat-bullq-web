'use client';

import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSocket } from '@/lib/socket';
import {
  EVOLUTION_SOCKET_EVENTS,
  evolutionService,
  type EvolutionConnectionEvent,
  type EvolutionQr,
  type EvolutionQrEvent,
} from '../evolution.service';

/** Plano B caso o socket perca um evento: pergunta à API a cada 10 s. */
export const QR_POLL_INTERVAL_MS = 10_000;

const qrKey = (channelId: string) => ['evolution-qr', channelId] as const;

/**
 * QR Code da conexão. Só roda enquanto `enabled` (modal aberto): o QR nunca é
 * pedido sozinho, só quando alguém clica em conectar/reconectar.
 *
 * - O QR novo chega pelo socket (`evolution:qr`) assim que a Evolution gera.
 * - O status chega pelo socket (`evolution:connection`).
 * - Enquanto não conecta, consulta o GET /qr a cada 10 s; para quando
 *   conecta ou quando o modal fecha (gcTime 0 descarta o QR velho).
 */
export function useEvolutionQr(channelId: string, enabled: boolean) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: qrKey(channelId),
    queryFn: () => evolutionService.getQr(channelId),
    enabled,
    gcTime: 0,
    retry: 1,
    refetchOnWindowFocus: false,
    refetchInterval: (q) => (q.state.data?.state === 'open' ? false : QR_POLL_INTERVAL_MS),
  });

  useEffect(() => {
    if (!enabled) return;
    const socket = getSocket();
    const key = qrKey(channelId);

    // O socket só avisa que há QR novo (a imagem não vai para a sala da
    // empresa inteira); a imagem vem do GET /qr, que é só para admin.
    const onQr = (payload: EvolutionQrEvent) => {
      if (payload?.channelId !== channelId) return;
      void queryClient.invalidateQueries({ queryKey: key });
    };
    const onConnection = (payload: EvolutionConnectionEvent) => {
      if (payload?.channelId !== channelId) return;
      queryClient.setQueryData<EvolutionQr>(key, (prev) => ({
        state: payload.state,
        qrBase64: payload.state === 'open' ? null : prev?.qrBase64 ?? null,
      }));
    };

    socket.on(EVOLUTION_SOCKET_EVENTS.qr, onQr);
    socket.on(EVOLUTION_SOCKET_EVENTS.connection, onConnection);
    return () => {
      socket.off(EVOLUTION_SOCKET_EVENTS.qr, onQr);
      socket.off(EVOLUTION_SOCKET_EVENTS.connection, onConnection);
    };
  }, [channelId, enabled, queryClient]);

  return query;
}
