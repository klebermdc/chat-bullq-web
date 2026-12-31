import { describe, it, expect } from 'vitest';
import { ehStatusDeMensagem, statusDaTela, aplicaStatusEvento, statusTooltip } from './message-status';

describe('statusTooltip — status simples', () => {
  it('traduz os status do ciclo de vida', () => {
    expect(statusTooltip('QUEUED')).toBe('Enviando…');
    expect(statusTooltip('SENT')).toBe('Enviado pro provedor');
    expect(statusTooltip('DELIVERED')).toBe('Entregue ao destinatário');
    expect(statusTooltip('READ')).toBe('Lida');
  });

  it('devolve o próprio status quando não conhece', () => {
    expect(statusTooltip('COISA_NOVA')).toBe('COISA_NOVA');
  });
});

describe('statusTooltip — códigos de erro da Meta', () => {
  // `formatMetaError` na API compõe `[code] title: message`, então o código
  // numérico chega no `failedReason` e é por ele que casamos — não pelo texto
  // em inglês, que a Meta muda sem avisar.

  it('131049: explica que reenviar não adianta', () => {
    const t = statusTooltip(
      'FAILED',
      '[131049] Message Undeliverable: This message was not delivered to maintain healthy ecosystem engagement.',
    );
    expect(t).toContain('marketing');
    expect(t).toContain('Reenviar não adianta');
    expect(t).not.toContain('ecosystem');
  });

  it('131050: cliente pediu pra sair do marketing', () => {
    const t = statusTooltip('FAILED', '[131050] User has stopped receipt of marketing messages.');
    expect(t).toContain('optou por não receber');
  });

  it('131047: janela de 24h expirada', () => {
    const t = statusTooltip('FAILED', '[131047] Re-engagement message');
    expect(t).toContain('24h');
    expect(t).toContain('template');
  });

  it('132000: variáveis do template não batem', () => {
    const t = statusTooltip('FAILED', '[132000] Template Param Count Mismatch');
    expect(t).toContain('variáveis');
  });
});

describe('statusTooltip — degradação', () => {
  // Mensagens antigas (anteriores ao fix do `failedReason` na API #154) não
  // têm código nenhum. Não podem sumir da tela — mostramos o texto cru.
  it('sem código conhecido, mostra o motivo cru', () => {
    expect(statusTooltip('FAILED', 'Request failed with status code 400')).toBe(
      'Falhou: Request failed with status code 400',
    );
  });

  it('código desconhecido cai no texto cru, não some', () => {
    expect(statusTooltip('FAILED', '[999999] Coisa Nova: detalhe')).toBe(
      'Falhou: [999999] Coisa Nova: detalhe',
    );
  });

  it('sem motivo nenhum', () => {
    expect(statusTooltip('FAILED')).toBe('Falhou ao enviar');
  });
});

/**
 * A REGRA da TELA (133º caminho): o `messages.status` é um recurso COMPARTILHADO
 * e DISPUTADO. O BANCO já lê a REGRA (helper compartilhado, dentro da TRAVA) e o
 * EVENTO já publica o que o BANCO gravou (131º e 132º caminhos) — mas a TELA
 * escrevia o status do payload por cima, sem REGRA.
 *
 * O spec fixa o COMPORTAMENTO, não a implementação: a regra é a MESMA da API
 * (`resolveStatusAfterReceipt`) e os dois lados precisam concordar.
 */
describe('statusDaTela — a TELA não volta atrás no status da mensagem', () => {
  it('NÃO REBAIXA: a tela já mostra a prova e chega um status MENOR atrasado', () => {
    // ENVIO atrasado depois do RECIBO: o evento do ENVIO ('sent') não pode
    // trocar a 'read' que a tela já mostra.
    expect(statusDaTela('READ', 'SENT')).toBe('READ');
    expect(statusDaTela('READ', 'DELIVERED')).toBe('READ');
    expect(statusDaTela('DELIVERED', 'SENT')).toBe('DELIVERED');
    expect(statusDaTela('DELIVERED', 'QUEUED')).toBe('DELIVERED');
  });

  it('A PROVA que chega pelo evento DESFAZ o aviso de falha', () => {
    // 117º caminho: a prova de entrega ganha do aviso do provedor.
    expect(statusDaTela('FAILED', 'READ')).toBe('READ');
    expect(statusDaTela('FAILED', 'DELIVERED')).toBe('DELIVERED');
    expect(statusDaTela('SENT', 'READ')).toBe('READ');
    expect(statusDaTela('SENT', 'DELIVERED')).toBe('DELIVERED');
  });

  it('O aviso de falha NÃO rebaixa quem já foi entregue/lido', () => {
    expect(statusDaTela('DELIVERED', 'FAILED')).toBe('DELIVERED');
    expect(statusDaTela('READ', 'FAILED')).toBe('READ');
  });

  it('SEM PROVA: vale o mais avançado da ESCADA', () => {
    expect(statusDaTela('QUEUED', 'SENT')).toBe('SENT');
    expect(statusDaTela('SENT', 'QUEUED')).toBe('SENT');
    expect(statusDaTela('SENT', 'FAILED')).toBe('FAILED');
    expect(statusDaTela('FAILED', 'SENT')).toBe('FAILED');
    expect(statusDaTela('QUEUED', 'QUEUED')).toBe('QUEUED');
  });

  it('entre as DUAS provas, vale a mais forte', () => {
    expect(statusDaTela('DELIVERED', 'READ')).toBe('READ');
    expect(statusDaTela('READ', 'DELIVERED')).toBe('READ');
  });

  it('valor inválido NÃO entra: a TELA não inventa status', () => {
    expect(ehStatusDeMensagem('READ')).toBe(true);
    expect(ehStatusDeMensagem('NAO_EXISTE')).toBe(false);
    expect(ehStatusDeMensagem(undefined)).toBe(false);
    expect(ehStatusDeMensagem(null)).toBe(false);
    expect(ehStatusDeMensagem(42)).toBe(false);

    // Evento sem status: a tela não mexe no que já mostra.
    expect(statusDaTela('READ', undefined)).toBe('READ');
    expect(statusDaTela('READ', 'NAO_EXISTE')).toBe('READ');
    // Status novo inválido e tela sem status ainda: não há o que mostrar.
    expect(statusDaTela(undefined, 'NAO_EXISTE')).toBeUndefined();
    expect(statusDaTela(undefined, 'READ')).toBe('READ');
  });
});

/**
 * O PONTO onde o dado é GRAVADO na tela: a lista que vai para o cache.
 *
 * Antes da correção, o handler fazia `status: payload.status` — o EVENTO
 * escrevia por cima, sem REGRA. Este spec passa pela MESMA função que o
 * handler chama, então desfazer SÓ o comportamento faz ele falhar.
 */
describe('aplicaStatusEvento — o que vai para o cache da tela', () => {
  const mensagens = [
    { id: 'm1', status: 'READ' },
    { id: 'm2', status: 'SENT' },
    { id: 'm3', status: 'DELIVERED' },
  ];

  it('o evento atrasado NAO rebaixa o status que a tela ja mostra', () => {
    // O ENVIO ("sent") chega depois do RECIBO ("read"): a tela continua 'read'.
    const out = aplicaStatusEvento(mensagens, ['m1'], 'SENT');
    expect(out[0].status).toBe('READ');
  });

  it('a prova que chega pelo evento DESFAZ o aviso de falha na tela', () => {
    const out = aplicaStatusEvento(
      [{ id: 'm1', status: 'FAILED' }],
      ['m1'],
      'READ',
    );
    expect(out[0].status).toBe('READ');
  });

  it('o aviso de falha NAO rebaixa quem ja foi entregue/lido na tela', () => {
    const out = aplicaStatusEvento(mensagens, ['m1', 'm3'], 'FAILED');
    expect(out[0].status).toBe('READ');
    expect(out[2].status).toBe('DELIVERED');
    // A que ainda nao tem prova VIRA falha.
    const out2 = aplicaStatusEvento(mensagens, ['m2'], 'FAILED');
    expect(out2[1].status).toBe('FAILED');
  });

  it('a marca d agua do Instagram nomeia VARIAS mensagens de uma vez', () => {
    const out = aplicaStatusEvento(mensagens, ['m1', 'm2', 'm3'], 'READ');
    expect(out.map((m) => m.status)).toEqual(['READ', 'READ', 'READ']);
  });

  it('so as mensagens nomeadas pelo evento mudam', () => {
    const out = aplicaStatusEvento(mensagens, ['m2'], 'READ');
    expect(out[0]).toBe(mensagens[0]);
    expect(out[1].status).toBe('READ');
    expect(out[2]).toBe(mensagens[2]);
  });

  it('evento sem status valido nao mexe na tela', () => {
    const out = aplicaStatusEvento(mensagens, ['m1', 'm2', 'm3'], undefined);
    expect(out).toEqual(mensagens);
    const out2 = aplicaStatusEvento(mensagens, ['m1'], 'NAO_EXISTE');
    expect(out2[0].status).toBe('READ');
  });

  it('evento sem nenhuma mensagem nomeada nao mexe na tela', () => {
    const out = aplicaStatusEvento(mensagens, [], 'READ');
    expect(out).toEqual(mensagens);
  });
});
