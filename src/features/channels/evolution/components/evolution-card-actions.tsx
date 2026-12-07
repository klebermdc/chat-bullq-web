'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { PlugZap, QrCode, UsersRound } from 'lucide-react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { getErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import type { Channel } from '../../services/channels.service';
import { evolutionService } from '../evolution.service';
import { evolutionStateKey, useEvolutionState } from '../hooks/use-evolution-state';
import { EvolutionConnectDialog, type EvolutionConnectStep } from './evolution-connect-dialog';

interface EvolutionCardActionsProps {
  channel: Channel;
  /** Mesma classe dos botões do rodapé dos outros cartões. */
  actionClassName: string;
}

/**
 * Rodapé do cartão de Grupos VIP. "Reconectar" só gera QR quando alguém
 * clica: o sistema nunca reconecta sozinho, nem troca de número.
 */
export function EvolutionCardActions({ channel, actionClassName }: EvolutionCardActionsProps) {
  const queryClient = useQueryClient();
  const { data } = useEvolutionState(channel.id);
  const { confirm, confirmDialog } = useConfirm();
  const [dialogStep, setDialogStep] = useState<EvolutionConnectStep | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const isConnected = data?.state === 'open';

  const handleLogout = async () => {
    const ok = await confirm({
      title: 'Desconectar o WhatsApp dos grupos?',
      description:
        'O número sai deste canal e as publicações nos grupos param. Os grupos e a comunidade continuam no WhatsApp. Para voltar, clique em Reconectar e leia um novo QR Code.',
      confirmLabel: 'Desconectar',
      destructive: true,
    });
    if (!ok) return;
    setIsLoggingOut(true);
    try {
      await evolutionService.logout(channel.id);
      toast.success('WhatsApp dos grupos desconectado.');
      await queryClient.invalidateQueries({ queryKey: evolutionStateKey(channel.id) });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Não foi possível desconectar.'));
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setDialogStep('qr')} title="Ler um novo QR Code" className={actionClassName}>
        <QrCode aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Reconectar</span>
      </button>
      <button
        type="button"
        onClick={() => setDialogStep('community')}
        disabled={!isConnected}
        title={isConnected ? 'Trocar comunidade' : 'Conecte o número para escolher a comunidade'}
        className={actionClassName}
      >
        <UsersRound aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Trocar comunidade</span>
      </button>
      <button
        type="button"
        onClick={handleLogout}
        disabled={isLoggingOut || data?.state === 'close'}
        title="Desconectar o número"
        className={cn(actionClassName, 'text-urgent-ink hover:bg-urgent-wash')}
      >
        <PlugZap aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Desconectar</span>
      </button>

      <EvolutionConnectDialog
        channel={dialogStep ? channel : null}
        initialStep={dialogStep ?? 'qr'}
        onClose={() => setDialogStep(null)}
      />
      {confirmDialog}
    </>
  );
}
