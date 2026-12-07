import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HandoffCartPanel, parseHandoffCart } from './handoff-cart-panel';

const CART = {
  url: 'https://reservas.orlandofastpass.com.br/pt/checkout/2afc446e3cb1475e920b2aa904004ba6',
  cashTotal: 5304.44,
  cardTotal: 5554.38,
  maxInstallments: 10,
  lines: ['WALT DISNEY WORLD · BASE TICKETS · 2 dias · 04/03/2027 · 2 adultos'],
  skipped: [],
  builtAt: '2026-12-07T12:00:00.000Z',
};

describe('parseHandoffCart', () => {
  it('lê o carrinho pronto dos args da transferência', () => {
    expect(parseHandoffCart({ cart: CART })).toEqual({ kind: 'built', cart: CART });
  });

  it('lê o aviso quando o carrinho não foi montado', () => {
    expect(parseHandoffCart({ cartError: 'Carrinho não montado: x' })).toEqual({
      kind: 'error',
      message: 'Carrinho não montado: x',
    });
  });

  it.each([
    [{}],
    [{ cart: { ...CART, url: 'javascript:alert(1)' } }],
    [{ cart: { ...CART, cashTotal: '10' } }],
    [{ cart: 'x' }],
  ])('ignora args sem carrinho válido (%j)', (args) => {
    expect(parseHandoffCart(args)).toBeNull();
  });
});

describe('HandoffCartPanel', () => {
  it('mostra o link, os totais e os itens do carrinho', () => {
    const html = renderToStaticMarkup(<HandoffCartPanel args={{ cart: CART }} />);

    expect(html).toContain(`href="${CART.url}"`);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('Abrir carrinho');
    expect(html).toContain('R$\u00a05.304,44');
    expect(html).toContain('10x de R$\u00a0555,44');
    expect(html).toContain('WALT DISNEY WORLD · BASE TICKETS');
  });

  it('lista o que ficou de fora', () => {
    const html = renderToStaticMarkup(
      <HandoffCartPanel args={{ cart: { ...CART, skipped: ['Six Flags (1 dia): não achei esse ingresso na loja'] } }} />,
    );

    expect(html).toContain('Ficou de fora');
    expect(html).toContain('Six Flags');
  });

  it('mostra o aviso quando não deu para montar', () => {
    const html = renderToStaticMarkup(<HandoffCartPanel args={{ cartError: 'Carrinho não montado: catálogo da loja indisponível' }} />);

    expect(html).toContain('catálogo da loja indisponível');
    expect(html).not.toContain('Abrir carrinho');
  });

  it('não renderiza nada sem carrinho', () => {
    expect(renderToStaticMarkup(<HandoffCartPanel args={{ summary: 'x' }} />)).toBe('');
  });
});
