/** Mesmos limites e chaves da API (POST /central-tickets). */
export const TITLE_MIN = 3;
export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 50_000;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;

export const CENTRAL_PRIORITY_OPTIONS = [
  { value: 'baixa', label: 'Baixa' },
  { value: 'media', label: 'Média' },
  { value: 'alta', label: 'Alta' },
  { value: 'urgente', label: 'Urgente' },
] as const;

export type CentralTicketPriority = (typeof CENTRAL_PRIORITY_OPTIONS)[number]['value'];
export const DEFAULT_PRIORITY: CentralTicketPriority = 'media';

/** Título válido para enviar (a API exige 3–200 caracteres). */
export function isTitleValid(title: string): boolean {
  const length = title.trim().length;
  return length >= TITLE_MIN && length <= TITLE_MAX;
}

/** Descrição obrigatória, até 50.000 caracteres. */
export function isDescriptionValid(description: string): boolean {
  const length = description.trim().length;
  return length > 0 && length <= DESCRIPTION_MAX;
}

/** Mensagem de erro do print, ou null se a imagem pode ir. */
export function validateImage(file: Pick<File, 'type' | 'size'>): string | null {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return 'Envie uma imagem PNG, JPG, WEBP ou GIF.';
  }
  if (file.size > MAX_IMAGE_BYTES) return 'A imagem passa de 10 MB.';
  return null;
}

/** Primeira imagem colada (Ctrl+V de um print), ou null. */
export function imageFromClipboard(items: ArrayLike<DataTransferItem> | null | undefined): File | null {
  if (!items) return null;
  for (const item of Array.from(items)) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (file) return file;
    }
  }
  return null;
}

/** Só abre link http(s) vindo da API. */
export function isSafeLink(link: unknown): link is string {
  if (typeof link !== 'string') return false;
  try {
    const { protocol } = new URL(link);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}
