// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenCentralTicketDialog } from './open-central-ticket-dialog';

const { create, toastSuccess, toastWarning, toastError } = vi.hoisted(() => ({
  create: vi.fn(),
  toastSuccess: vi.fn(),
  toastWarning: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock('../services/central-tickets.service', () => ({ centralTicketsService: { create } }));
vi.mock('sonner', () => ({ toast: { success: toastSuccess, warning: toastWarning, error: toastError } }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();

async function render(open = true) {
  await act(async () => {
    root.render(<OpenCentralTicketDialog open={open} onClose={onClose} pagina="/inbox" />);
  });
}

/** Digita como o usuário: o React só vê a mudança pelo setter nativo + evento input. */
async function type(id: string, value: string) {
  const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null;
  if (!el) throw new Error(`campo ${id} não encontrado`);
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const submitButton = () =>
  Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Abrir chamado') as
    | HTMLButtonElement
    | undefined;

async function clickSubmit() {
  await act(async () => {
    submitButton()?.click();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  [create, toastSuccess, toastWarning, toastError, onClose].forEach((fn) => fn.mockReset());
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('OpenCentralTicketDialog', () => {
  it('só libera o envio com título (3+) e descrição', async () => {
    await render();
    expect(submitButton()?.disabled).toBe(true);

    await type('central-ticket-title', 'ab');
    await type('central-ticket-description', 'Travou');
    expect(submitButton()?.disabled).toBe(true);

    await type('central-ticket-title', 'Inbox travou');
    expect(submitButton()?.disabled).toBe(false);
  });

  it('prioridade começa em Média', async () => {
    await render();
    expect((document.getElementById('central-ticket-priority') as HTMLSelectElement).value).toBe('media');
  });

  it('envia com a página atual, fecha e avisa com link para o chamado', async () => {
    // Arrange
    create.mockResolvedValue({ codigo: 'HELP-12', link: 'https://c/t/HELP-12', anexoFalhou: false });
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    await render();
    await type('central-ticket-title', 'Inbox travou');
    await type('central-ticket-description', 'Não carrega desde hoje');

    // Act
    await clickSubmit();

    // Assert
    expect(create).toHaveBeenCalledWith({
      titulo: 'Inbox travou',
      descricao: 'Não carrega desde hoje',
      prioridade: 'media',
      pagina: '/inbox',
      arquivo: null,
    });
    expect(onClose).toHaveBeenCalled();
    const [message, options] = toastSuccess.mock.calls[0];
    expect(message).toBe('HELP-12 aberto na Central');
    expect(options.action.label).toBe('Ver chamado');
    options.action.onClick();
    expect(open).toHaveBeenCalledWith('https://c/t/HELP-12', '_blank', 'noopener,noreferrer');
    expect(toastWarning).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('avisa quando o print não foi anexado', async () => {
    create.mockResolvedValue({ codigo: 'HELP-13', link: 'https://c/t/HELP-13', anexoFalhou: true });
    await render();
    await type('central-ticket-title', 'Inbox travou');
    await type('central-ticket-description', 'Não carrega');

    await clickSubmit();

    expect(toastWarning).toHaveBeenCalledWith(expect.stringContaining('print'));
  });

  it('mostra a mensagem da API e mantém o diálogo aberto', async () => {
    create.mockRejectedValue(new Error('Você ainda não tem acesso à Central de Chamados. Peça acesso ao Kleber.'));
    await render();
    await type('central-ticket-title', 'Inbox travou');
    await type('central-ticket-description', 'Não carrega');

    await clickSubmit();

    expect(toastError).toHaveBeenCalledWith(
      'Você ainda não tem acesso à Central de Chamados. Peça acesso ao Kleber.',
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it('recusa print que não é imagem', async () => {
    await render();
    const input = document.getElementById('central-ticket-file') as HTMLInputElement;
    const pdf = new File(['x'], 'doc.pdf', { type: 'application/pdf' });

    await act(async () => {
      Object.defineProperty(input, 'files', { value: [pdf], configurable: true });
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(document.body.textContent).toContain('Envie uma imagem PNG, JPG, WEBP ou GIF.');
  });

  it('limpa o formulário ao reabrir', async () => {
    await render();
    await type('central-ticket-title', 'Inbox travou');
    await render(false);
    await render(true);

    expect((document.getElementById('central-ticket-title') as HTMLInputElement).value).toBe('');
  });
});
