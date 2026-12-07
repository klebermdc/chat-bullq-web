import { describe, expect, it } from 'vitest';
import { isMessagingChannel, messagingChannelsOnly } from './messaging-channels';

describe('messagingChannelsOnly', () => {
  it('tira o canal de Grupos VIP das listas de atendimento', () => {
    const channels = [
      { id: '1', type: 'WHATSAPP_OFFICIAL' },
      { id: '2', type: 'WHATSAPP_EVOLUTION' },
      { id: '3', type: 'INSTAGRAM' },
      { id: '4', type: 'WHATSAPP_ZAPPFY' },
    ];

    expect(messagingChannelsOnly(channels).map((c) => c.id)).toEqual(['1', '3', '4']);
  });

  it('não altera a lista recebida', () => {
    const channels = [{ type: 'WHATSAPP_EVOLUTION' }];

    messagingChannelsOnly(channels);

    expect(channels).toHaveLength(1);
  });

  it('considera de atendimento qualquer tipo que não seja Grupos VIP', () => {
    expect(isMessagingChannel({ type: 'WHATSAPP_OFFICIAL' })).toBe(true);
    expect(isMessagingChannel({ type: 'WHATSAPP_EVOLUTION' })).toBe(false);
  });
});
