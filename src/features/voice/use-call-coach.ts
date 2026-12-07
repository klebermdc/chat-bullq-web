// src/features/voice/use-call-coach.ts
'use client';

import { useCallback, useEffect, useReducer, useState } from 'react';
import { RoomEvent, type Room } from 'livekit-client';
import {
  COACH_TOPIC,
  decodeCoachMessage,
  getCallCoachContext,
  nextCoachContext,
  type CallCoachContext,
  type CoachContextEvent,
} from './call-coach';
import { coachReducer, INITIAL_COACH_UI } from './coach-reducer';

/**
 * Copiloto da ligação: busca roteiro/objeções da agência e ouve o tópico "copiloto".
 * Contexto que falha ou vem desligado → painel antigo continua.
 * Ao desligar (sala vira null) o painel do copiloto segue até a fase sumir.
 */
export function useCallCoach(conversationId: string, room: Room | null) {
  const [context, setContext] = useState<CallCoachContext | null>(null);
  const [ui, dispatch] = useReducer(coachReducer, INITIAL_COACH_UI);

  useEffect(() => {
    // Sem sala (desligou): contexto e estado ficam congelados até o painel fechar.
    if (!room) return;
    let alive = true;
    const apply = (event: CoachContextEvent) => {
      if (alive) setContext((prev) => nextCoachContext(prev, event));
    };
    apply({ type: 'roomChanged', hasRoom: true });
    dispatch({ type: 'reset' });
    getCallCoachContext(conversationId).then(
      (loaded) => apply({ type: 'loaded', context: loaded }),
      () => apply({ type: 'failed' }),
    );
    const onData = (payload: Uint8Array, _participant?: unknown, _kind?: unknown, topic?: string) => {
      if (topic !== COACH_TOPIC) return;
      const state = decodeCoachMessage(payload);
      if (state) dispatch({ type: 'received', state });
    };
    room.on(RoomEvent.DataReceived, onData);
    return () => {
      alive = false;
      room.off(RoomEvent.DataReceived, onData);
    };
  }, [conversationId, room]);

  const dismissObjection = useCallback(() => dispatch({ type: 'dismissObjection' }), []);
  return { context, ui, dismissObjection };
}
