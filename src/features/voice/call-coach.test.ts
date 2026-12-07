// src/features/voice/call-coach.test.ts
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }));

import { api } from '@/lib/api';
import {
  buildScriptView,
  decodeCoachMessage,
  getCallCoachContext,
  isTalkAlert,
  nextCoachContext,
  type CallCoachContext,
  type CoachState,
} from './call-coach';

const STATE: CoachState = {
  seq: 4,
  talk: { sellerPct: 70, clientPct: 30 },
  mood: 'desconfiado',
  script: [{ id: 'oque', done: true, evidence: 'Disney' }, { id: 'quando', done: false }],
  nextId: 'quando',
  objection: { id: 'mais_barato', quote: 'vi mais barato' },
  aiStatus: 'ok',
};
const CONTEXT: CallCoachContext = {
  enabled: true,
  talkRatioAlert: 65,
  script: [
    { id: 'oque', label: 'O quê', ask: 'O que você procura?', required: true },
    { id: 'quando', label: 'Quando', ask: 'Qual o 1º dia de parque?', required: true },
    { id: 'perfil', label: 'Perfil', ask: null, required: false },
  ],
  objections: [],
};
const encode = (value: unknown) => new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value));

describe('decodeCoachMessage', () => {
  it('aceita o CoachState do agente', () => {
    expect(decodeCoachMessage(encode(STATE))).toEqual(STATE);
  });

  it('recusa JSON quebrado e formato errado', () => {
    expect(decodeCoachMessage(encode('{"seq":'))).toBeNull();
    expect(decodeCoachMessage(encode({ ...STATE, aiStatus: 'talvez' }))).toBeNull();
    expect(decodeCoachMessage(encode({ seq: 1 }))).toBeNull();
  });
});

describe('isTalkAlert', () => {
  it('só quando o consultor passa do limite', () => {
    expect(isTalkAlert({ sellerPct: 66, clientPct: 34 }, 65)).toBe(true);
    expect(isTalkAlert({ sellerPct: 65, clientPct: 35 }, 65)).toBe(false);
    expect(isTalkAlert({ sellerPct: 0, clientPct: 0 }, 65)).toBe(false);
  });
});

describe('buildScriptView', () => {
  it('textos do contexto + estado do agente; PRÓXIMA só se pendente', () => {
    const view = buildScriptView(CONTEXT, STATE);
    expect(view).toMatchObject({ done: 1, total: 3 });
    expect(view.rows[0]).toEqual({ id: 'oque', label: 'O quê', ask: 'O que você procura?', done: true, evidence: 'Disney' });
    expect(view.next).toMatchObject({ id: 'quando', ask: 'Qual o 1º dia de parque?' });
  });

  it('sem estado ainda: tudo pendente e sem PRÓXIMA', () => {
    expect(buildScriptView(CONTEXT, null)).toMatchObject({ done: 0, total: 3, next: null });
  });
});

describe('getCallCoachContext', () => {
  it('GET com a conversa na query e desembrulha { data }', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: CONTEXT } });
    await expect(getCallCoachContext('cv1')).resolves.toEqual(CONTEXT);
    expect(api.get).toHaveBeenCalledWith('/voice/seller-calls/coach-context', { params: { conversationId: 'cv1' } });
  });
});

describe('nextCoachContext', () => {
  it('sala some ao desligar: o contexto fica (painel do copiloto segue no "Encerrada")', () => {
    const loaded = nextCoachContext(null, { type: 'loaded', context: CONTEXT });
    expect(nextCoachContext(loaded, { type: 'roomChanged', hasRoom: false })).toBe(CONTEXT);
  });

  it('sala nova limpa o contexto da ligação anterior; falha → painel antigo', () => {
    expect(nextCoachContext(CONTEXT, { type: 'roomChanged', hasRoom: true })).toBeNull();
    expect(nextCoachContext(CONTEXT, { type: 'failed' })).toBeNull();
  });

  it('ligação fechada (fim do "Encerrada") limpa o contexto: a próxima não pisca o painel antigo', () => {
    expect(nextCoachContext(CONTEXT, { type: 'callClosed' })).toBeNull();
  });
});
