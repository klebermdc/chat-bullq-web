'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth-store';
import { centralTicketsService } from '../services/central-tickets.service';

const CONFIG_STALE_MS = 10 * 60_000;

/** O botão "Abrir chamado" só aparece quando a API liga a Central para a org. Erro = desligado. */
export function useCentralTicketsConfig(): { enabled: boolean } {
  const { activeOrgId } = useAuthStore();
  const { data, isError } = useQuery({
    queryKey: ['central-tickets', 'config', activeOrgId],
    queryFn: centralTicketsService.getConfig,
    staleTime: CONFIG_STALE_MS,
    retry: false,
    enabled: !!activeOrgId,
  });
  return { enabled: !isError && data?.enabled === true };
}
