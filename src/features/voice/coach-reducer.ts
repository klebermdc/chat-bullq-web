// src/features/voice/coach-reducer.ts
import type { CoachState } from './call-coach';

export interface CoachUiState {
  /** Último estado aceito do agente. */
  last: CoachState | null;
  /** Objeção em tela (fixa até fechar ou até vir estado sem objeção). */
  objection: CoachState['objection'];
  /** Objeção que o consultor fechou: não reaparece enquanto o agente mandar a mesma. */
  dismissedObjectionId: string | null;
}

export type CoachAction = { type: 'received'; state: CoachState } | { type: 'dismissObjection' } | { type: 'reset' };

export const INITIAL_COACH_UI: CoachUiState = { last: null, objection: null, dismissedObjectionId: null };

function receive(ui: CoachUiState, state: CoachState): CoachUiState {
  if (ui.last && state.seq <= ui.last.seq) return ui;
  if (!state.objection) return { last: state, objection: null, dismissedObjectionId: null };
  const dismissed = state.objection.id === ui.dismissedObjectionId;
  return { last: state, objection: dismissed ? null : state.objection, dismissedObjectionId: ui.dismissedObjectionId };
}

export function coachReducer(ui: CoachUiState, action: CoachAction): CoachUiState {
  switch (action.type) {
    case 'received':
      return receive(ui, action.state);
    case 'dismissObjection':
      return { ...ui, objection: null, dismissedObjectionId: ui.objection?.id ?? ui.dismissedObjectionId };
    case 'reset':
      return INITIAL_COACH_UI;
  }
}
