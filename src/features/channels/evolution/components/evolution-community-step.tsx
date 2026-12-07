'use client';

import { useQuery } from '@tanstack/react-query';
import { RefreshCw, UsersRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { getErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { evolutionService } from '../evolution.service';
import { memberCountLabel } from '../evolution-format';

export const evolutionCommunitiesKey = (channelId: string) => ['evolution-communities', channelId] as const;

interface EvolutionCommunityStepProps {
  channelId: string;
  selectedJid: string | null;
  onSelect: (jid: string, name: string) => void;
}

/**
 * Escolha da Comunidade onde as ofertas serão publicadas. A API só devolve o
 * grupo de avisos de cada Comunidade — os grupos comuns de clientes que esse
 * número tiver nunca aparecem aqui.
 */
export function EvolutionCommunityStep({ channelId, selectedJid, onSelect }: EvolutionCommunityStepProps) {
  const query = useQuery({
    queryKey: evolutionCommunitiesKey(channelId),
    queryFn: () => evolutionService.listCommunities(channelId),
    retry: 1,
  });
  const communities = query.data ?? [];

  const refreshButton = (
    <Button type="button" variant="outline" size="sm" onClick={() => query.refetch()} loading={query.isFetching}>
      <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
      Atualizar lista
    </Button>
  );

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Só aparecem Comunidades porque nelas os participantes não veem o número uns dos outros.
      </p>

      {query.isLoading ? (
        <LoadingState label="Buscando as comunidades…" />
      ) : query.isError ? (
        <EmptyState
          size="sm"
          title="Não foi possível buscar as comunidades"
          description={getErrorMessage(query.error, 'Confira se o número continua conectado e tente de novo.')}
          action={refreshButton}
        />
      ) : communities.length === 0 ? (
        <EmptyState
          size="sm"
          icon={UsersRound}
          title="Nenhuma comunidade neste número"
          description="Crie a comunidade no celular do número dos grupos: no WhatsApp, abra a aba Comunidades e toque em Nova comunidade. Depois volte aqui e atualize a lista."
          action={refreshButton}
        />
      ) : (
        <>
          <fieldset className="space-y-2">
            <legend className="sr-only">Comunidade</legend>
            {communities.map((c) => {
              const checked = c.jid === selectedJid;
              return (
                <label
                  key={c.jid}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors',
                    checked ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted',
                  )}
                >
                  <input
                    type="radio"
                    name="evolution-community"
                    value={c.jid}
                    checked={checked}
                    onChange={() => onSelect(c.jid, c.name)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{c.name}</span>
                    <span className="block text-xs text-muted-foreground">{memberCountLabel(c.size)}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
          <div className="flex justify-end">{refreshButton}</div>
        </>
      )}
    </div>
  );
}
