'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  preferencesService,
  type InboxPreferences,
  type UserPreferences,
} from '../services/preferences.service';
import { useOrgId } from '@/hooks/use-org-query-key';
import { createDebouncedPatch } from '../lib/debounced-patch';

const PREFERENCES_DEBOUNCE_MS = 400;

type UpdateFn = (patch: InboxPreferences) => void;

interface UseInboxPreferencesResult {
  preferences: InboxPreferences;
  isLoaded: boolean;
  update: UpdateFn;
}

export function useInboxPreferences(): UseInboxPreferencesResult {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  const queryKey = ['user-preferences', orgId];

  const { data, isSuccess } = useQuery({
    queryKey,
    queryFn: () => preferencesService.get(),
    enabled: Boolean(orgId),
    staleTime: Infinity,
    gcTime: Infinity,
  });

  // Merge patches quickly on the client, debounce the network write to avoid
  // saving every intermediate click when toggling multi-selects. Ao desmontar,
  // o pendente é gravado na hora (antes era descartado junto com o timer).
  // O writer vive o componente inteiro e grava direto pelo serviço (funciona
  // mesmo já desmontado). Lê a chave (empresa) atual por ref — com a chave da
  // 1ª renderização a gravação mesclaria num cache vazio e apagaria o resto.
  const queryKeyRef = useRef(queryKey);
  useEffect(() => {
    queryKeyRef.current = queryKey;
  });

  const [writer] = useState(() =>
    createDebouncedPatch<InboxPreferences>((pending) => {
      const key = queryKeyRef.current;
      const current = queryClient.getQueryData<UserPreferences>(key) ?? {};
      preferencesService
        .patch({ inbox: { ...(current.inbox ?? {}), ...pending } })
        .then((merged) => queryClient.setQueryData(key, merged))
        .catch((err) => {
          console.error('Falha ao salvar preferências da inbox', err);
          // Volta a tela para o que está salvo de verdade.
          queryClient.invalidateQueries({ queryKey: key });
        });
    }, PREFERENCES_DEBOUNCE_MS),
  );

  useEffect(() => () => writer.flush(), [writer]);

  const update = useCallback<UpdateFn>(
    (patch) => {
      const previous = queryClient.getQueryData<UserPreferences>(queryKey) ?? {};
      const nextInbox: InboxPreferences = { ...(previous.inbox ?? {}), ...patch };
      queryClient.setQueryData<UserPreferences>(queryKey, {
        ...previous,
        inbox: nextInbox,
      });
      writer.schedule(patch);
    },
    [queryClient, writer, queryKey],
  );

  return {
    preferences: data?.inbox ?? {},
    isLoaded: isSuccess,
    update,
  };
}
