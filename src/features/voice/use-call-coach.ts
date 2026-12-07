// src/features/voice/use-call-coach.ts
'use client';

import { useCallback, useEffect, useReducer, useState } from 'react';
import { RoomEvent, type Room } from 'livekit-client';
import { COACH_TOPIC, decodeCoachMessage, getCallCoachContext, type CallCoachContext } from './call-coach';
import { coachReducer, INITIAL_COACH_UI } from './coach-reducer';

/**
 * Copiloto da ligação: busca roteiro/objeções da agência e ouve o tópico "copiloto".
 * Contexto que falha ou vem desligado → painel antigo continua.
 */
export function useCallCoach(conversationId: string, room: Room | null) {
  const [context, setContext] = useState<CallCoachContext | null>(null);
  const [ui, dispatch] = useReducer(coachReducer, INITIAL_COACH_UI);

  useEffect(() => {
    if (!room) return;
    let alive = true;
    dispatch({ type: 'reset' });
    getCallCoachContext(conversationId).then(
      (loaded) => {
        if (alive) setContext(loaded);
      },
      () => {
        if (alive) setContext(null);
      },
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
      setContext(null);
    };
  }, [conversationId, room]);

  const dismissObjection = useCallback(() => dispatch({ type: 'dismissObjection' }), []);
  return { context, ui, dismissObjection };
}
