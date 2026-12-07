import type { EvolutionConnectionState, EvolutionState } from './evolution.service';

export type EvolutionBadgeVariant = 'success' | 'hot' | 'urgent' | 'neutral';

export interface EvolutionStatusView {
  label: string;
  variant: EvolutionBadgeVariant;
}

const STATUS_VIEWS: Record<EvolutionConnectionState, EvolutionStatusView> = {
  open: { label: 'Conectado', variant: 'success' },
  connecting: { label: 'Aguardando conexão', variant: 'hot' },
  close: { label: 'Desconectado', variant: 'urgent' },
};

const UNKNOWN_STATUS: EvolutionStatusView = { label: 'Status indisponível', variant: 'neutral' };

export function evolutionStatusView(state: EvolutionConnectionState | null | undefined): EvolutionStatusView {
  return state ? STATUS_VIEWS[state] ?? UNKNOWN_STATUS : UNKNOWN_STATUS;
}

/** "número final 1724 · Sala de Dono" — só com o que a API devolveu. */
export function connectedNumberLine(info: Pick<EvolutionState, 'ownerLast4' | 'profileName'> | null | undefined): string | null {
  if (!info) return null;
  const parts = [
    info.ownerLast4 ? `número final ${info.ownerLast4}` : null,
    info.profileName?.trim() || null,
  ].filter((p): p is string => !!p);
  return parts.length > 0 ? parts.join(' · ') : null;
}

const INSTANCE_PREFIX = 'grupos';
const INSTANCE_SLUG_MAX = 24;
const INSTANCE_SUFFIX_LENGTH = 6;

function randomSuffix(): string {
  const bytes = new Uint8Array(INSTANCE_SUFFIX_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
}

/**
 * Nome da instância na Evolution: só letras minúsculas, números e hífen, com
 * um sufixo aleatório para duas organizações nunca colidirem.
 */
export function buildInstanceName(channelName: string, suffix: string = randomSuffix()): string {
  const slug = channelName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, INSTANCE_SLUG_MAX)
    .replace(/-+$/g, '');
  return [INSTANCE_PREFIX, slug, suffix].filter(Boolean).join('-');
}

export function memberCountLabel(size: number): string {
  return `${size.toLocaleString('pt-BR')} ${size === 1 ? 'membro' : 'membros'}`;
}
