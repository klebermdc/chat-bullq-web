// src/features/voice/components/call-coach-blocks.tsx
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isTalkAlert, MOOD_VIEW, type CoachMood, type CoachObjection, type CoachTalk, type ScriptView } from '../call-coach';

export function TalkBar({ talk, alertPct }: { talk: CoachTalk; alertPct: number }) {
  const alert = isTalkAlert(talk, alertPct);
  return (
    <section aria-label="Tempo de fala">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{`Consultor ${talk.sellerPct}%`}</span>
        <span>{`Cliente ${talk.clientPct}%`}</span>
      </div>
      <div
        role="img"
        aria-label={`Consultor ${talk.sellerPct}%, cliente ${talk.clientPct}%`}
        className="mt-1 h-2 overflow-hidden rounded-full bg-muted"
      >
        <div className={`h-full ${alert ? 'bg-orange-500' : 'bg-primary'}`} style={{ width: `${talk.sellerPct}%` }} />
      </div>
      {alert && <p role="status" className="mt-1 text-xs text-orange-600">{`Você passou de ${alertPct}% da fala: pergunte e escute.`}</p>}
    </section>
  );
}

export function MoodBadge({ mood }: { mood: CoachMood | null }) {
  const view = mood ? MOOD_VIEW[mood] : null;
  return (
    <p className="text-sm">
      <span className="text-muted-foreground">Humor do cliente: </span>
      {view ? `${view.emoji} ${view.label}` : '—'}
    </p>
  );
}

export function ObjectionCard({ objection, quote, onClose }: { objection: CoachObjection; quote: string; onClose: () => void }) {
  return (
    <section aria-label="Objeção do cliente" aria-live="polite" className="rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium">“{quote || objection.trigger}”</p>
        <Button variant="ghost" size="sm" className="size-9 p-0" onClick={onClose} aria-label="Fechar objeção">
          <X className="size-4" />
        </Button>
      </div>
      {objection.do && (
        <p className="mt-2">
          <strong>Faça:</strong> {objection.do}
        </p>
      )}
      <p className="mt-1 italic">{objection.say}</p>
      {objection.dont && (
        <p className="mt-1 text-muted-foreground">
          <strong>Não faça:</strong> {objection.dont}
        </p>
      )}
    </section>
  );
}

export function ScriptList({ view }: { view: ScriptView }) {
  return (
    <section aria-label="Roteiro">
      <p className="text-sm font-semibold">{`Roteiro ${view.done} de ${view.total}`}</p>
      {view.next && (
        <div className="mt-2 rounded-lg border border-primary bg-primary/5 p-3 text-sm">
          <p className="text-xs font-semibold uppercase text-primary">Próxima</p>
          <p className="font-medium">{view.next.label}</p>
          {view.next.ask && <p className="mt-1 italic">{view.next.ask}</p>}
        </div>
      )}
      <ul className="mt-2 space-y-1 text-sm">
        {view.rows.map((row) => (
          <li key={row.id} className="flex gap-2">
            <span aria-hidden>{row.done ? '✅' : '⬜'}</span>
            <span>
              <span className={row.done ? 'text-muted-foreground' : ''}>{row.label}</span>
              {row.evidence && <span className="block text-xs text-muted-foreground">“{row.evidence}”</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
