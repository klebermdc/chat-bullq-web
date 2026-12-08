import { beforeEach, describe, expect, it, vi } from 'vitest';

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { get, post } }));

import { centralTicketsService } from './central-tickets.service';

beforeEach(() => {
  get.mockReset();
  post.mockReset();
});

describe('centralTicketsService.getConfig', () => {
  it('lê enabled do envelope { data } ou do corpo direto', async () => {
    get.mockResolvedValueOnce({ data: { data: { enabled: true } } });
    await expect(centralTicketsService.getConfig()).resolves.toEqual({ enabled: true });

    get.mockResolvedValueOnce({ data: { enabled: true } });
    await expect(centralTicketsService.getConfig()).resolves.toEqual({ enabled: true });

    expect(get).toHaveBeenCalledWith('/central-tickets/config');
  });

  it('qualquer coisa diferente de true é desligado', async () => {
    get.mockResolvedValueOnce({ data: { data: { enabled: 'sim' } } });
    await expect(centralTicketsService.getConfig()).resolves.toEqual({ enabled: false });
  });
});

describe('centralTicketsService.create', () => {
  it('manda multipart com os campos aparados, página e print', async () => {
    // Arrange
    const result = { codigo: 'HELP-12', link: 'https://c/t/HELP-12', anexoFalhou: false };
    post.mockResolvedValueOnce({ data: { data: result } });
    const arquivo = new File(['x'], 'print.png', { type: 'image/png' });

    // Act
    const res = await centralTicketsService.create({
      titulo: '  Inbox travou ',
      descricao: ' Não carrega ',
      prioridade: 'alta',
      pagina: '/inbox',
      arquivo,
    });

    // Assert
    expect(res).toEqual(result);
    const [url, form, config] = post.mock.calls[0];
    expect(url).toBe('/central-tickets');
    expect(form).toBeInstanceOf(FormData);
    expect(form.get('titulo')).toBe('Inbox travou');
    expect(form.get('descricao')).toBe('Não carrega');
    expect(form.get('prioridade')).toBe('alta');
    expect(form.get('pagina')).toBe('/inbox');
    expect((form.get('arquivo') as File).name).toBe('print.png');
    expect(config.headers['Content-Type']).toBe('multipart/form-data');
  });

  it('não manda página nem arquivo quando não há', async () => {
    post.mockResolvedValueOnce({ data: { codigo: 'HELP-1', link: 'https://c/t/HELP-1', anexoFalhou: false } });

    await centralTicketsService.create({ titulo: 'abc', descricao: 'x', prioridade: 'media', arquivo: null });

    const form = post.mock.calls[0][1] as FormData;
    expect(form.has('pagina')).toBe(false);
    expect(form.has('arquivo')).toBe(false);
  });
});
