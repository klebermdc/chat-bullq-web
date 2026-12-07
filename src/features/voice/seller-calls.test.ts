import { describe, expect, it } from 'vitest';
import { blockedReason, callAction, formatDuration, micErrorMessage, permissionSentMessage, phaseFromSipStatus } from './seller-calls';

const base = { canCall: false, canRequest: false, permission: 'no_permission', windowOpen: true, dialerConfigured: true };

describe('ligação do vendedor', () => {
  it('estado a partir do sip.callStatus do cliente', () => {
    expect(phaseFromSipStatus(undefined, false)).toBe('conectando');
    expect(phaseFromSipStatus('dialing', true)).toBe('chamando');
    expect(phaseFromSipStatus('ringing', true)).toBe('chamando');
    expect(phaseFromSipStatus('active', true)).toBe('em_ligacao');
    expect(phaseFromSipStatus('hangup', true)).toBe('encerrada');
  });

  it('decide entre ligar, pedir permissão ou avisar', () => {
    expect(callAction({ ...base, canCall: true })).toBe('LIGAR');
    expect(callAction({ ...base, canRequest: true })).toBe('PEDIR_PERMISSAO');
    expect(callAction(base)).toBe('AVISAR');
  });

  it('explica por que não dá para ligar', () => {
    expect(blockedReason({ ...base, dialerConfigured: false })).toContain('não está configurada');
    expect(blockedReason({ ...base, windowOpen: false })).toContain('janela de 24h');
    expect(blockedReason(base)).toContain('1 pedido por dia');
  });

  it('formata a duração', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(125)).toBe('2:05');
  });
});

describe('permissionSentMessage', () => {
  it('avisa que o pedido foi e que é só clicar de novo depois do aceite', () => {
    expect(permissionSentMessage('Kleber')).toBe('Pedido de permissão enviado para Kleber. Quando aceitar, clique no telefone de novo para ligar.');
    expect(permissionSentMessage(null)).toContain('para o cliente.');
  });
});

describe('micErrorMessage', () => {
  it('explica como liberar quando o navegador nega o microfone', () => {
    const err = new DOMException('denied', 'NotAllowedError');
    expect(micErrorMessage(err)).toMatch(/bloqueou o microfone/);
  });

  it('avisa quando não há microfone no computador', () => {
    const err = new DOMException('none', 'NotFoundError');
    expect(micErrorMessage(err)).toMatch(/Nenhum microfone/);
  });

  it('não se mete em erros que não são do microfone', () => {
    expect(micErrorMessage(new Error('rede'))).toBeNull();
  });
});
