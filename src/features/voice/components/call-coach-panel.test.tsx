// src/features/voice/components/call-coach-panel.test.tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CallCoachContext, CoachState } from '../call-coach';
import { INITIAL_COACH_UI, type CoachUiState } from '../coach-reducer';
import { CallCoachPanel } from './call-coach-panel';

const CONTEXT: CallCoachContext = {
  enabled: true,
  talkRatioAlert: 65,
  script: [
    { id: 'oque', label: 'O quê', ask: 'O que você procura?', required: true },
    { id: 'quando', label: 'Quando', ask: 'Qual o 1º dia de parque?', required: true },
    { id: 'perfil', label: 'Perfil', ask: null, required: false },
  ],
  objections: [{ id: 'mais_barato', trigger: 'Achei mais barato', do: 'Peça o carrinho', say: 'Me manda o link desse carrinho?', dont: 'Encerrar' }],
};
const STATE: CoachState = {
  seq: 2,
  talk: { sellerPct: 80, clientPct: 20 },
  mood: 'desconfiado',
  script: [{ id: 'oque', done: true, evidence: 'Disney' }, { id: 'quando', done: false }, { id: 'perfil', done: false }],
  nextId: 'quando',
  objection: { id: 'mais_barato', quote: 'vi mais barato' },
  aiStatus: 'indisponivel',
};
const render = (ui: CoachUiState) =>
  renderToStaticMarkup(
    <CallCoachPanel contactName="Kleber" status="Em ligação · 1:02" controls={<button type="button">Desligar</button>} context={CONTEXT} ui={ui} onDismissObjection={() => {}} />,
  );

describe('CallCoachPanel', () => {
  it('mostra fala com alerta, humor, objeção, roteiro N de M, PRÓXIMA e aviso de IA', () => {
    const html = render({ last: STATE, objection: STATE.objection, dismissedObjectionId: null });
    expect(html).toContain('Kleber');
    expect(html).toContain('Em ligação · 1:02');
    expect(html).toContain('Consultor 80%');
    expect(html).toContain('bg-orange-500');
    expect(html).toContain('🤨 Desconfiado');
    expect(html).toContain('vi mais barato');
    expect(html).toContain('Me manda o link desse carrinho?');
    expect(html).toContain('Roteiro 1 de 3');
    expect(html).toContain('Qual o 1º dia de parque?');
    expect(html).toContain('Dicas indisponíveis');
  });

  it('acessibilidade: barra descrita, alerta e aviso como status, objeção anunciada, ✕ grande', () => {
    const html = render({ last: STATE, objection: STATE.objection, dismissedObjectionId: null });
    expect(html).toContain('role="img" aria-label="Consultor 80%, cliente 20%"');
    expect(html).toMatch(/role="status"[^>]*>Você passou de 65%/);
    expect(html).toMatch(/role="status"[^>]*>Dicas indisponíveis/);
    expect(html).toMatch(/aria-label="Objeção do cliente" aria-live="polite"/);
    expect(html).toMatch(/class="[^"]*size-9 p-0[^"]*"[^>]*aria-label="Fechar objeção"/);
  });

  it('antes da 1ª mensagem: sem objeção, sem aviso, roteiro 0 de 3', () => {
    const html = render(INITIAL_COACH_UI);
    expect(html).toContain('Roteiro 0 de 3');
    expect(html).not.toContain('Dicas indisponíveis');
    expect(html).not.toContain('Objeção do cliente');
  });

  it('sem roteiro na agência: só tempo de fala e humor', () => {
    const html = renderToStaticMarkup(
      <CallCoachPanel contactName={null} status="Chamando" controls={null} context={{ ...CONTEXT, script: [] }} ui={INITIAL_COACH_UI} onDismissObjection={() => {}} />,
    );
    expect(html).not.toContain('Roteiro');
    expect(html).toContain('Humor do cliente');
  });
});
