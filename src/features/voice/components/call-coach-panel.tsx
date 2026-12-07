// src/features/voice/components/call-coach-panel.tsx
'use client';

import type { ReactNode } from 'react';
import { buildScriptView, type CallCoachContext } from '../call-coach';
import type { CoachUiState } from '../coach-reducer';
import { MoodBadge, ObjectionCard, ScriptList, TalkBar } from './call-coach-blocks';

const EMPTY_TALK = { sellerPct: 0, clientPct: 0 };

interface Props {
  contactName: string | null;
  /** "Em ligação · 1:02" etc. */
  status: string;
  /** Mudo/Desligar (os mesmos do painel antigo). */
  controls: ReactNode;
  context: CallCoachContext;
  ui: CoachUiState;
  onDismissObjection: () => void;
}

/** Ligação com copiloto: painel lateral no computador, tela inteira no celular. */
export function CallCoachPanel({ contactName, status, controls, context, ui, onDismissObjection }: Props) {
  const state = ui.last;
  const view = buildScriptView(context, state);
  const objection = ui.objection ? context.objections.find((o) => o.id === ui.objection?.id) : undefined;
  return (
    <aside
      role="dialog"
      aria-label="Ligação pelo WhatsApp com copiloto"
      className="fixed inset-0 z-[1000] flex flex-col overflow-y-auto bg-background sm:inset-y-0 sm:left-auto sm:right-0 sm:w-96 sm:border-l sm:border-border sm:shadow-lg"
    >
      <header className="sticky top-0 z-10 border-b border-border bg-background p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <p className="truncate font-semibold">{contactName ?? 'Cliente'}</p>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {status}
        </p>
        {controls}
      </header>
      <div className="flex flex-col gap-4 p-4">
        <TalkBar talk={state?.talk ?? EMPTY_TALK} alertPct={context.talkRatioAlert} />
        <MoodBadge mood={state?.mood ?? null} />
        {objection && ui.objection && <ObjectionCard objection={objection} quote={ui.objection.quote} onClose={onDismissObjection} />}
        {view.total > 0 && <ScriptList view={view} />}
        {state?.aiStatus === 'indisponivel' && <p role="status" className="text-xs text-muted-foreground">Dicas indisponíveis</p>}
      </div>
    </aside>
  );
}
