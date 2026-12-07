import { api } from '@/lib/api';

/**
 * Canal "WhatsApp Grupos VIP" (Evolution API, conexão por QR Code).
 *
 * Esse número existe só para publicar ofertas na Comunidade do WhatsApp —
 * nunca é o número oficial de atendimento e não aparece no Inbox.
 */
export type EvolutionConnectionState = 'open' | 'connecting' | 'close';

export interface EvolutionQr {
  state: EvolutionConnectionState;
  /** data:image/png;base64,... — null quando já conectado ou ainda gerando. */
  qrBase64: string | null;
}

export interface EvolutionState {
  state: EvolutionConnectionState;
  ownerLast4: string | null;
  profileName: string | null;
}

/** Grupo de avisos de uma Comunidade (a API nunca devolve grupo comum). */
export interface EvolutionCommunity {
  jid: string;
  name: string;
  size: number;
}

/** Payloads dos eventos de socket da sala da organização. */
/** Só o sinal de QR novo; a imagem vem do GET /qr (admin). */
export interface EvolutionQrEvent {
  channelId: string;
}

export interface EvolutionConnectionEvent {
  channelId: string;
  state: EvolutionConnectionState;
}

export const EVOLUTION_SOCKET_EVENTS = {
  qr: 'evolution:qr',
  connection: 'evolution:connection',
} as const;

const base = (channelId: string) => `/channels/${channelId}/evolution`;

export const evolutionService = {
  async getQr(channelId: string): Promise<EvolutionQr> {
    const { data } = await api.get<{ data: EvolutionQr }>(`${base(channelId)}/qr`);
    return data.data;
  },

  async getState(channelId: string): Promise<EvolutionState> {
    const { data } = await api.get<{ data: EvolutionState }>(`${base(channelId)}/state`);
    return data.data;
  },

  async logout(channelId: string): Promise<void> {
    await api.post(`${base(channelId)}/logout`);
  },

  async listCommunities(channelId: string): Promise<EvolutionCommunity[]> {
    const { data } = await api.get<{ data: EvolutionCommunity[] }>(`${base(channelId)}/communities`);
    return data.data;
  },

  async setAnnounceGroup(channelId: string, jid: string): Promise<void> {
    await api.put(`${base(channelId)}/announce-group`, { jid });
  },
};
