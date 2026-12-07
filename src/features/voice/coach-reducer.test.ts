// src/features/voice/coach-reducer.test.ts
import { describe, expect, it } from 'vitest';
import type { CoachState } from './call-coach';
import { coachReducer, INITIAL_COACH_UI, type CoachUiState } from './coach-reducer';

const state = (seq: number, objection: CoachState['objection'] = null): CoachState => ({
  seq,
  talk: { sellerPct: 50, clientPct: 50 },
  mood: 'neutro',
  script: [],
  nextId: null,
  objection,
  aiStatus: 'ok',
});
const OBJ = { id: 'mais_barato', quote: 'vi mais barato' };
const receive = (ui: CoachUiState, s: CoachState) => coachReducer(ui, { type: 'received', state: s });

describe('coachReducer', () => {
  it('descarta seq menor ou igual ao último', () => {
    const a = receive(INITIAL_COACH_UI, state(5));
    expect(receive(a, state(4))).toBe(a);
    expect(receive(a, state(5))).toBe(a);
    expect(receive(a, state(6)).last?.seq).toBe(6);
  });

  it('objeção fica até fechar; fechada não volta enquanto for a mesma', () => {
    const shown = receive(INITIAL_COACH_UI, state(1, OBJ));
    expect(shown.objection).toEqual(OBJ);
    const closed = coachReducer(shown, { type: 'dismissObjection' });
    expect(closed.objection).toBeNull();
    expect(receive(closed, state(2, OBJ)).objection).toBeNull();
    const other = { id: 'desconto', quote: 'tem desconto?' };
    expect(receive(closed, state(3, other)).objection).toEqual(other);
  });

  it('estado sem objeção limpa o cartão e libera a mesma objeção depois', () => {
    const closed = coachReducer(receive(INITIAL_COACH_UI, state(1, OBJ)), { type: 'dismissObjection' });
    const clean = receive(closed, state(2));
    expect(clean).toMatchObject({ objection: null, dismissedObjectionId: null });
    expect(receive(clean, state(3, OBJ)).objection).toEqual(OBJ);
  });

  it('reset volta ao início (nova ligação)', () => {
    expect(coachReducer(receive(INITIAL_COACH_UI, state(9, OBJ)), { type: 'reset' })).toEqual(INITIAL_COACH_UI);
  });
});
