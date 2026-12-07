import { z } from 'zod';
import { api } from '@/lib/api';

/** Tópico do canal de dados do LiveKit onde o transcritor publica o copiloto. */
export const COACH_TOPIC = 'copiloto';

const moodSchema = z.enum(['interessado', 'neutro', 'desconfiado', 'desinteressado']);

const coachStateSchema = z.object({
  seq: z.number().int().nonnegative(),
  talk: z.object({ sellerPct: z.number().min(0).max(100), clientPct: z.number().min(0).max(100) }),
  mood: moodSchema.nullable(),
  script: z.array(z.object({ id: z.string(), done: z.boolean(), evidence: z.string().optional() })),
  nextId: z.string().nullable(),
  objection: z.object({ id: z.string(), quote: z.string() }).nullable(),
  aiStatus: z.enum(['ok', 'indisponivel']),
});

/** Contrato agente → web (spec, seção 2). */
export type CoachState = z.infer<typeof coachStateSchema>;
export type CoachMood = z.infer<typeof moodSchema>;
export type CoachTalk = CoachState['talk'];

export interface CoachScriptItem {
  id: string;
  label: string;
  ask: string | null;
  required: boolean;
}

export interface CoachObjection {
  id: string;
  trigger: string;
  do: string;
  say: string;
  dont: string;
}

export interface CallCoachContext {
  enabled: boolean;
  talkRatioAlert: number;
  script: CoachScriptItem[];
  objections: CoachObjection[];
}

const unwrap = <T,>(body: { data: T }): T => body.data;

export async function getCallCoachContext(conversationId: string): Promise<CallCoachContext> {
  const { data } = await api.get('/voice/seller-calls/coach-context', { params: { conversationId } });
  return unwrap(data);
}

export type CoachContextEvent =
  | { type: 'roomChanged'; hasRoom: boolean }
  | { type: 'loaded'; context: CallCoachContext }
  | { type: 'failed' }
  | { type: 'callClosed' };

/**
 * Contexto do copiloto ao longo da ligação. Sala nova → limpa (outra ligação);
 * sala some (desligou) → mantém, para o painel seguir na tela durante o "Encerrada";
 * ligação fechada (painel some) → limpa, para a próxima não mostrar a anterior.
 */
export function nextCoachContext(prev: CallCoachContext | null, event: CoachContextEvent): CallCoachContext | null {
  switch (event.type) {
    case 'roomChanged':
      return event.hasRoom ? null : prev;
    case 'loaded':
      return event.context;
    case 'failed':
    case 'callClosed':
      return null;
  }
}

const decoder = new TextDecoder();

/** Mensagem do canal de dados (dado externo): inválida → null. */
export function decodeCoachMessage(payload: Uint8Array): CoachState | null {
  try {
    const parsed = coachStateSchema.safeParse(JSON.parse(decoder.decode(payload)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export const MOOD_VIEW: Record<CoachMood, { emoji: string; label: string }> = {
  interessado: { emoji: '🙂', label: 'Interessado' },
  neutro: { emoji: '😐', label: 'Neutro' },
  desconfiado: { emoji: '🤨', label: 'Desconfiado' },
  desinteressado: { emoji: '😕', label: 'Desinteressado' },
};

/** Barra laranja: o consultor passou do limite da agência. */
export function isTalkAlert(talk: CoachTalk, alertPct: number): boolean {
  return talk.sellerPct + talk.clientPct > 0 && talk.sellerPct > alertPct;
}

export interface ScriptRow {
  id: string;
  label: string;
  ask: string | null;
  done: boolean;
  evidence: string | null;
}

export interface ScriptView {
  rows: ScriptRow[];
  done: number;
  total: number;
  next: ScriptRow | null;
}

/** Junta os textos do contexto (web) com o estado ao vivo (ids do agente). */
export function buildScriptView(context: CallCoachContext, state: CoachState | null): ScriptView {
  const rows = context.script.map((item) => {
    const status = state?.script.find((s) => s.id === item.id);
    return { id: item.id, label: item.label, ask: item.ask, done: status?.done ?? false, evidence: status?.evidence ?? null };
  });
  const next = rows.find((row) => row.id === state?.nextId && !row.done) ?? null;
  return { rows, done: rows.filter((row) => row.done).length, total: rows.length, next };
}
