import { describe, expect, it } from 'vitest';
import { mergeLatestMessages } from './merge-latest';

type M = { id: string; externalId: string | null; createdAt: string; status?: string };

const msg = (id: string, minute: number, extra: Partial<M> = {}): M => ({
  id,
  externalId: null,
  createdAt: new Date(Date.UTC(2026, 8, 18, 10, minute)).toISOString(),
  ...extra,
});

describe('mergeLatestMessages', () => {
  it('appends messages the socket missed, keeping chronological order', () => {
    const cached = [msg('a', 1), msg('b', 2)];
    const latest = [msg('b', 2), msg('c', 3), msg('d', 4)];
    const { messages, added } = mergeLatestMessages(cached, latest);
    expect(messages.map((m) => m.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(added).toBe(2);
  });

  // Quem rolou pra cima carregou histórico: o backfill não pode jogá-lo fora.
  it('keeps older history that is not in the latest page', () => {
    const cached = [msg('old1', 0), msg('old2', 1), msg('b', 2)];
    const { messages } = mergeLatestMessages(cached, [msg('b', 2), msg('c', 3)]);
    expect(messages.map((m) => m.id)).toEqual(['old1', 'old2', 'b', 'c']);
  });

  it('updates an existing message with the fresh server copy (status ticks)', () => {
    const cached = [msg('a', 1, { status: 'SENT' })];
    const { messages, added } = mergeLatestMessages(cached, [msg('a', 1, { status: 'READ' })]);
    expect(messages[0].status).toBe('READ');
    expect(added).toBe(0);
  });

  it('dedupes an optimistic copy by externalId', () => {
    const cached = [msg('temp', 1, { externalId: 'wamid.1' })];
    const { messages, added } = mergeLatestMessages(cached, [msg('real', 1, { externalId: 'wamid.1' })]);
    expect(messages).toHaveLength(1);
    expect(added).toBe(0);
  });

  it('returns the same array reference when nothing changed', () => {
    const cached = [msg('a', 1)];
    const { messages } = mergeLatestMessages(cached, [msg('a', 1)]);
    expect(messages).toBe(cached);
  });

  // ─────────────────────────────────────────────────────────────────────
  // 134º CAMINHO: o BACKFILL é o terceiro consumidor do status na TELA e
  // era o único dos três que NÃO lia a REGRA.
  //
  // O banco já lê a REGRA (`status` nunca regride) e o EVENTO
  // (`message:status`) publica o RESULTADO (133º caminho). O backfill
  // (este arquivo) fazia `{...cached, ...incoming}`: a cópia do SERVIDOR —
  // um SNAPSHOT do banco tirado no instante da requisição — escrevia por
  // cima do status que a tela já mostrava.
  //
  // A janela é real: o backfill roda a cada 60 s e a cada focus/visibility/
  // online, e o recibo da Meta chega pelo socket em processo SEPARADO. O
  // recibo chega primeiro -> a tela sobe para "entregue"/"lida" pelo EVENTO
  // -> o backfill seguinte traz o snapshot ANTERIOR -> a tela volta para
  // "enviado".
  // ─────────────────────────────────────────────────────────────────────

  it('does not send the screen BACK when the server copy is an older snapshot', () => {
    // A tela já recebeu o recibo de LEITURA pelo socket.
    const cached = [msg('a', 1, { status: 'READ' })];
    // O backfill trouxe o snapshot ANTERIOR do banco (ainda "enviado").
    const { messages } = mergeLatestMessages(cached, [msg('a', 1, { status: 'SENT' })]);
    expect(messages[0].status).toBe('READ');
  });

  it('does not send the screen BACK from "lida" to "entregue"', () => {
    const cached = [msg('a', 1, { status: 'READ' })];
    const { messages } = mergeLatestMessages(cached, [msg('a', 1, { status: 'DELIVERED' })]);
    expect(messages[0].status).toBe('READ');
  });

  it('keeps the server copy when it is MORE advanced (the normal case)', () => {
    const cached = [msg('a', 1, { status: 'SENT' })];
    const { messages } = mergeLatestMessages(cached, [msg('a', 1, { status: 'DELIVERED' })]);
    expect(messages[0].status).toBe('DELIVERED');
  });

  it('the proof of delivery undoes the failure warning on the screen', () => {
    // A tela mostrou "falhou"; o servidor ja provou a entrega.
    const cached = [msg('a', 1, { status: 'FAILED' })];
    const { messages } = mergeLatestMessages(cached, [msg('a', 1, { status: 'DELIVERED' })]);
    expect(messages[0].status).toBe('DELIVERED');
  });

  it('the failure warning does not downgrade a message already delivered', () => {
    const cached = [msg('a', 1, { status: 'DELIVERED' })];
    const { messages } = mergeLatestMessages(cached, [msg('a', 1, { status: 'FAILED' })]);
    expect(messages[0].status).toBe('DELIVERED');
  });

  it('adopts the server copy when the screen has no status yet', () => {
    const cached = [msg('a', 1)];
    const { messages } = mergeLatestMessages(cached, [msg('a', 1, { status: 'SENT' })]);
    expect(messages[0].status).toBe('SENT');
  });

  it('does not invent a status when the server copy has none', () => {
    const cached = [msg('a', 1, { status: 'READ' })];
    const { messages } = mergeLatestMessages(cached, [msg('a', 1)]);
    expect(messages[0].status).toBe('READ');
  });

  it('ignores a status the server does not know (it does not invent one)', () => {
    const cached = [msg('a', 1, { status: 'SENT' })];
    const { messages } = mergeLatestMessages(cached, [msg('a', 1, { status: 'NAO_EXISTE' })]);
    expect(messages[0].status).toBe('SENT');
  });
});
