'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Smartphone } from 'lucide-react';
import { getErrorMessage } from '@/lib/errors';
import { useEvolutionQr } from '../hooks/use-evolution-qr';
import { evolutionStateKey, useEvolutionState } from '../hooks/use-evolution-state';
import { connectedNumberLine } from '../evolution-format';

const QR_SIZE_CLS = 'h-64 w-64';

interface EvolutionQrStepProps {
  channelId: string;
  /** Avisa o modal quando a conexão abre, para liberar o próximo passo. */
  onConnectedChange: (connected: boolean) => void;
}

export function EvolutionQrStep({ channelId, onConnectedChange }: EvolutionQrStepProps) {
  const queryClient = useQueryClient();
  const qr = useEvolutionQr(channelId, true);
  const isConnected = qr.data?.state === 'open';
  const info = useEvolutionState(channelId, isConnected);
  const numberLine = isConnected ? connectedNumberLine(info.data) : null;

  useEffect(() => {
    onConnectedChange(isConnected);
    // A conexão pode ter sido percebida pela consulta de 10 s, sem evento de
    // socket: pede de novo o final do número e o nome do perfil.
    if (isConnected) void queryClient.invalidateQueries({ queryKey: evolutionStateKey(channelId) });
  }, [isConnected, onConnectedChange, queryClient, channelId]);

  return (
    <div className="space-y-4">
      <div className="flex justify-center">
        <div
          className={`${QR_SIZE_CLS} flex items-center justify-center overflow-hidden rounded-xl border border-border bg-white`}
        >
          {isConnected ? (
            <CheckCircle2 aria-hidden="true" className="h-16 w-16 text-success-ink" />
          ) : qr.data?.qrBase64 ? (
            // eslint-disable-next-line @next/next/no-img-element -- data URL vinda da API, sem otimização do Next
            <img src={qr.data.qrBase64} alt="QR Code para conectar o WhatsApp dos grupos" className="h-full w-full" />
          ) : (
            <Loader2 aria-label="Gerando QR Code" className="h-8 w-8 animate-spin text-muted-foreground" />
          )}
        </div>
      </div>

      <p role="status" aria-live="polite" className="text-center text-sm font-medium">
        {isConnected ? (
          <span className="text-success-ink">Conectado ✓</span>
        ) : (
          <span className="text-muted-foreground">Aguardando leitura…</span>
        )}
      </p>
      {numberLine && <p className="text-center text-sm text-foreground">{numberLine}</p>}

      {qr.isError && !isConnected && (
        <p className="text-center text-xs text-urgent-ink">
          {getErrorMessage(qr.error, 'Não foi possível buscar o QR Code. Tentamos de novo em alguns segundos.')}
        </p>
      )}

      {!isConnected && (
        <ol className="space-y-1.5 rounded-xl border border-border bg-muted/40 p-3 text-sm text-foreground">
          <li className="flex items-center gap-2 font-medium">
            <Smartphone aria-hidden="true" className="h-4 w-4 shrink-0" />
            No celular do número dos grupos:
          </li>
          <li>1. Abra o WhatsApp.</li>
          <li>2. Toque em Dispositivos conectados.</li>
          <li>3. Toque em Conectar dispositivo e aponte a câmera para este QR Code.</li>
        </ol>
      )}
    </div>
  );
}
