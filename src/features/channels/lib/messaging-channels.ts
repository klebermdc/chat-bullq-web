/**
 * Canais que NÃO servem para conversar com cliente.
 *
 * O WhatsApp Grupos VIP (Evolution) só publica ofertas na Comunidade: não pode
 * aparecer em filtro do Inbox, em "Nova conversa", em templates, cadências,
 * automações nem em nenhuma lista onde se escolhe canal para mandar mensagem.
 *
 * Use como `select` do useQuery: o cache ['channels'] continua completo (a
 * página de Canais precisa dele) e cada tela recebe só o que pode usar.
 */
export const NON_MESSAGING_CHANNEL_TYPES: ReadonlySet<string> = new Set(['WHATSAPP_EVOLUTION']);

export function isMessagingChannel(channel: { type: string }): boolean {
  return !NON_MESSAGING_CHANNEL_TYPES.has(channel.type);
}

export function messagingChannelsOnly<T extends { type: string }>(channels: T[]): T[] {
  return channels.filter(isMessagingChannel);
}
