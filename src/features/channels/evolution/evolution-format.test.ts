import { describe, expect, it } from 'vitest';
import {
  buildInstanceName,
  connectedNumberLine,
  evolutionStatusView,
  memberCountLabel,
} from './evolution-format';

describe('evolutionStatusView', () => {
  it('traduz os estados da Evolution para o status da tela', () => {
    expect(evolutionStatusView('open')).toEqual({ label: 'Conectado', variant: 'success' });
    expect(evolutionStatusView('connecting').label).toBe('Aguardando conexão');
    expect(evolutionStatusView('close')).toEqual({ label: 'Desconectado', variant: 'urgent' });
  });

  it('mostra status indisponível quando a API não respondeu', () => {
    expect(evolutionStatusView(null).label).toBe('Status indisponível');
    expect(evolutionStatusView(undefined).variant).toBe('neutral');
  });
});

describe('connectedNumberLine', () => {
  it('junta o final do número e o nome do perfil', () => {
    expect(connectedNumberLine({ ownerLast4: '1724', profileName: 'OFP Grupos' })).toBe(
      'número final 1724 · OFP Grupos',
    );
  });

  it('usa só o que a API devolveu', () => {
    expect(connectedNumberLine({ ownerLast4: '1724', profileName: null })).toBe('número final 1724');
    expect(connectedNumberLine({ ownerLast4: null, profileName: '  ' })).toBeNull();
    expect(connectedNumberLine(null)).toBeNull();
  });
});

describe('buildInstanceName', () => {
  it('gera um nome sem acento, espaço ou símbolo', () => {
    expect(buildInstanceName('Grupos VIP — Orlando!', 'abc123')).toBe('grupos-grupos-vip-orlando-abc123');
  });

  it('limita o tamanho do trecho vindo do nome', () => {
    const name = buildInstanceName('a'.repeat(80), 'x1');
    expect(name).toBe(`grupos-${'a'.repeat(24)}-x1`);
  });

  it('funciona com nome só de símbolos', () => {
    expect(buildInstanceName('***', 'zz9')).toBe('grupos-zz9');
  });

  it('gera sufixos diferentes a cada chamada', () => {
    expect(buildInstanceName('Grupos')).not.toBe(buildInstanceName('Grupos'));
  });
});

describe('memberCountLabel', () => {
  it('usa singular e plural', () => {
    expect(memberCountLabel(1)).toBe('1 membro');
    expect(memberCountLabel(1250)).toBe('1.250 membros');
  });
});
