import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDebouncedPatch } from './debounced-patch';

describe('createDebouncedPatch', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('junta vários patches numa gravação só', () => {
    const write = vi.fn();
    const writer = createDebouncedPatch<Record<string, unknown>>(write, 400);

    writer.schedule({ a: 1 });
    writer.schedule({ b: 2 });
    vi.advanceTimersByTime(400);

    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith({ a: 1, b: 2 });
  });

  // Regressão: "Fixar conversa" fechava o menu antes dos 400 ms e a fixação
  // nunca era salva — sumia ao sair da inbox e voltar.
  it('flush grava na hora o que estava pendente', () => {
    const write = vi.fn();
    const writer = createDebouncedPatch<Record<string, unknown>>(write, 400);

    writer.schedule({ pinnedConversationIds: ['c1'] });
    writer.flush();
    vi.advanceTimersByTime(1000);

    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith({ pinnedConversationIds: ['c1'] });
  });

  it('flush sem nada pendente não grava', () => {
    const write = vi.fn();
    createDebouncedPatch(write, 400).flush();
    expect(write).not.toHaveBeenCalled();
  });
});
