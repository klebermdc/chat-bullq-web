import { api } from '@/lib/api';
import type { CentralTicketPriority } from '../lib/central-ticket-form';

export interface CentralTicketsConfig {
  enabled: boolean;
}

export interface CreateCentralTicketInput {
  titulo: string;
  descricao: string;
  prioridade: CentralTicketPriority;
  pagina?: string;
  arquivo?: File | null;
}

export interface CreateCentralTicketResult {
  /** "HELP-12" */
  codigo: string;
  link: string;
  /** true = o chamado abriu, mas o print não foi anexado. */
  anexoFalhou: boolean;
}

/** Upload de imagem pode passar dos 15 s padrão do cliente. */
const UPLOAD_TIMEOUT_MS = 60_000;

/** A API costuma envelopar em `{ data }`; aceita também o corpo direto. */
function unwrap<T>(body: unknown): T {
  if (body && typeof body === 'object' && 'data' in body) return (body as { data: T }).data;
  return body as T;
}

export const centralTicketsService = {
  async getConfig(): Promise<CentralTicketsConfig> {
    const { data } = await api.get('/central-tickets/config');
    return { enabled: unwrap<CentralTicketsConfig>(data)?.enabled === true };
  },

  async create(input: CreateCentralTicketInput): Promise<CreateCentralTicketResult> {
    const form = new FormData();
    form.append('titulo', input.titulo.trim());
    form.append('descricao', input.descricao.trim());
    form.append('prioridade', input.prioridade);
    if (input.pagina) form.append('pagina', input.pagina);
    if (input.arquivo) form.append('arquivo', input.arquivo, input.arquivo.name);
    const { data } = await api.post('/central-tickets', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: UPLOAD_TIMEOUT_MS,
    });
    return unwrap<CreateCentralTicketResult>(data);
  },
};
