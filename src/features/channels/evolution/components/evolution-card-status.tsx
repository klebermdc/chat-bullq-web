'use client';

import { UsersRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { Channel } from '../../services/channels.service';
import { useEvolutionState } from '../hooks/use-evolution-state';
import { connectedNumberLine, evolutionStatusView } from '../evolution-format';

/** Corpo do cartão do canal de Grupos VIP: status ao vivo e comunidade escolhida. */
export function EvolutionCardStatus({ channel }: { channel: Channel }) {
  const { data, isError } = useEvolutionState(channel.id);
  const view = evolutionStatusView(isError ? null : data?.state);
  const numberLine = data?.state === 'open' ? connectedNumberLine(data) : null;
  const communityName: string | undefined = channel.config?.announceGroupName;

  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={view.variant} role="status" aria-live="polite">
          {view.label}
        </Badge>
        {numberLine && <span className="text-xs text-muted-foreground">{numberLine}</span>}
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <UsersRound aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        {communityName ? (
          <span className="truncate">
            Comunidade: <span className="font-medium text-foreground">{communityName}</span>
          </span>
        ) : (
          <span>Nenhuma comunidade escolhida</span>
        )}
      </p>
    </div>
  );
}
