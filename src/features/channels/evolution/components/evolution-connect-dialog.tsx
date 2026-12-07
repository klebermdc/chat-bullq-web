'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/errors';
import type { Channel } from '../../services/channels.service';
import { evolutionService } from '../evolution.service';
import { evolutionStateKey } from '../hooks/use-evolution-state';
import { EvolutionQrStep } from './evolution-qr-step';
import { EvolutionCommunityStep } from './evolution-community-step';

export type EvolutionConnectStep = 'qr' | 'community';

interface EvolutionConnectDialogProps {
  /** null = fechado. O QR só é pedido enquanto o modal está aberto. */
  channel: Channel | null;
  initialStep?: EvolutionConnectStep;
  onClose: () => void;
}

export function EvolutionConnectDialog({ channel, initialStep = 'qr', onClose }: EvolutionConnectDialogProps) {
  if (!channel) return null;
  // `key` zera o passo e a escolha a cada abertura.
  return <ConnectDialogBody key={`${channel.id}-${initialStep}`} channel={channel} initialStep={initialStep} onClose={onClose} />;
}

function ConnectDialogBody({
  channel,
  initialStep,
  onClose,
}: Required<Omit<EvolutionConnectDialogProps, 'channel'>> & { channel: Channel }) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<EvolutionConnectStep>(initialStep);
  const [isConnected, setIsConnected] = useState(false);
  const [selected, setSelected] = useState<{ jid: string; name: string } | null>(
    channel.config?.announceGroupJid
      ? { jid: channel.config.announceGroupJid, name: channel.config.announceGroupName ?? '' }
      : null,
  );
  const [saving, setSaving] = useState(false);
  const unchanged = selected?.jid === channel.config?.announceGroupJid;

  const handleClose = () => {
    // O cartão volta a perguntar o status (o QR pode ter conectado ou não).
    void queryClient.invalidateQueries({ queryKey: evolutionStateKey(channel.id) });
    onClose();
  };

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await evolutionService.setAnnounceGroup(channel.id, selected.jid);
      toast.success(`Comunidade "${selected.name}" escolhida para as ofertas.`);
      await queryClient.invalidateQueries({ queryKey: ['channels'] });
      handleClose();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Não foi possível salvar a comunidade.'));
    } finally {
      setSaving(false);
    }
  };

  const footer =
    step === 'qr' ? (
      <>
        <Button type="button" variant="outline" onClick={handleClose}>
          {isConnected ? 'Escolher depois' : 'Fechar'}
        </Button>
        {isConnected && (
          <Button type="button" onClick={() => setStep('community')}>
            Escolher a comunidade
          </Button>
        )}
      </>
    ) : (
      <>
        <Button type="button" variant="outline" onClick={handleClose}>
          Cancelar
        </Button>
        <Button type="button" onClick={handleSave} loading={saving} disabled={!selected || unchanged}>
          Salvar comunidade
        </Button>
      </>
    );

  return (
    <Dialog
      open
      onClose={handleClose}
      size="md"
      title={step === 'qr' ? 'Conectar o WhatsApp dos grupos' : 'Escolha a comunidade'}
      description={channel.name}
      footer={footer}
    >
      {step === 'qr' ? (
        <EvolutionQrStep channelId={channel.id} onConnectedChange={setIsConnected} />
      ) : (
        <EvolutionCommunityStep
          channelId={channel.id}
          selectedJid={selected?.jid ?? null}
          onSelect={(jid, name) => setSelected({ jid, name })}
        />
      )}
    </Dialog>
  );
}
