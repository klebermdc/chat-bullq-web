import { api } from '@/lib/api';
import type { ProjectSummary } from '@/features/projects/services/projects.service';
import { isAudioMime, messageTypeForMime } from '../lib/media-kind';

/** Origem (scheme://host:port) da API, derivada do baseURL do client. */
function apiOrigin(): string {
  try {
    return new URL(api.defaults.baseURL || '').origin;
  } catch {
    return typeof window !== 'undefined' ? window.location.origin : '';
  }
}

/**
 * Torna absoluta uma URL de mídia servida pela API. URLs já absolutas passam
 * direto; caminhos relativos ("/api/v1/uploads/...") são resolvidos contra a
 * origem da API — necessário porque o <audio>/<img> carrega do host da página
 * (web), não da API, quando a URL não tem host.
 */
export function toAbsoluteApiUrl(url: string | undefined): string | undefined {
  if (!url || /^https?:\/\//i.test(url)) return url;
  return url.startsWith('/') ? `${apiOrigin()}${url}` : url;
}

export interface TagRef {
  id: string;
  name: string;
  color: string;
  /** Cor da letra escolhida em Configurações; nula = automática. */
  textColor?: string | null;
}

export interface TagLink {
  tag: TagRef;
}

export interface Contact {
  id: string;
  name: string | null;
  phone: string | null;
  avatarUrl: string | null;
  notes?: string | null;
  tags?: TagLink[];
}

export interface ChannelInfo {
  id: string;
  type: string;
  name: string;
  /** Só na lista: IA ligada no canal (null = segue a org). */
  aiEnabled?: boolean | null;
  /** Só na lista: vínculo com agente autônomo ativo (no máx. 1) — a Aline atende o canal. */
  aiAgentChannels?: readonly { id: string }[];
}

export interface AgentInfo {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface ConversationParticipant {
  userId: string;
  createdAt: string;
  user: AgentInfo;
  addedBy: { id: string; name: string } | null;
}

export interface LastMessage {
  id: string;
  type: string;
  content: Record<string, any>;
  direction: 'INBOUND' | 'OUTBOUND';
  createdAt: string;
}

export interface Conversation {
  id: string;
  organizationId: string;
  channelId: string;
  contactId: string;
  assignedToId: string | null;
  status: string;
  protocol: string | null;
  subject?: string | null;
  isGroup: boolean;
  isArchived?: boolean;
  archivedAt?: string | null;
  /** Venda perdida: código do motivo (ver features/pipelines/lib/lost-reasons). */
  lostReason?: string | null;
  lostNote?: string | null;
  lostAt?: string | null;
  /** true = aguardando resposta humana (aba "Esperando"). */
  awaitingHumanReply?: boolean;
  /** Livre (jsonb). Ex.: handoffBrief = ficha da Aline na transferência. */
  metadata?: Record<string, unknown> | null;
  lastMessageAt: string | null;
  createdAt: string;
  aiEnabled?: boolean | null;
  aiDisabledBy?: string | null;
  aiDisabledAt?: string | null;
  activeAgentId?: string | null;
  contact: Contact;
  channel: ChannelInfo;
  assignedTo: AgentInfo | null;
  /**
   * Vendedores incluídos na conversa (conversa compartilhada). A lista traz só
   * `userId` (selo); o detalhe traz também `user` (cabeçalho do chat).
   */
  participants?: { userId?: string; user?: AgentInfo }[];
  messages: LastMessage[];
  tags?: TagLink[];
  /** Cards do funil — usado pra mostrar o selo da etapa atual (ex.: "Coletando Informação"). */
  /** Transferência da Aline pendente de distribuição (lista manda no máx. 1). */
  aiPendingActions?: { id: string }[];
  cards?: {
    id: string;
    stage: { id: string; name: string; color?: string | null } | null;
    pipeline: { id: string; name: string } | null;
  }[];
  _count: { messages: number; scheduledMessages?: number };
  /** Inbound messages newer than the current user's lastReadAt cursor. */
  unreadCount?: number;
  /** Projeto do grupo (quando isGroup). null = sem projeto ainda. */
  project?: ProjectSummary | null;
  /** true = a Ficha do Pedido detectou divergência entre o pedido extraído e a proposta/carrinho. */
  hasOrderDivergence?: boolean;
  windowExpiresAt?: string | null;
  windowKind?: 'csw24' | 'ctwa72' | null;
}

export interface MessageSender {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface StoryReplyContext {
  id?: string;
  url?: string;
  kind?: 'reply' | 'mention';
}

export interface ReplyContext {
  externalMessageId?: string;
  story?: StoryReplyContext;
  ad?: { id?: string; title?: string };
  /** ID interno da Message original — preenchido quando a reply foi
   *  criada pela nossa UI (botão "Responder"). Usado pelo MessageBubble
   *  pra fazer scroll/highlight da msg original ao clicar no quote. */
  messageId?: string;
  /** Trecho da msg original (até ~120 chars) — UI mostra como preview. */
  previewText?: string;
  /** Nome de quem enviou a msg original — UI mostra acima do preview. */
  senderName?: string;
  /** A citada foi enviada por nós (atendente/bot). */
  fromMe?: boolean;
}

export interface TranscriptionResult {
  text: string;
  language?: string;
  durationMs?: number;
  provider: string;
  transcribedAt: string;
}

export interface MessageMetadata {
  isEcho?: boolean;
  replyTo?: ReplyContext | null;
  transcription?: TranscriptionResult | null;
  /** URL de playback (AAC/M4A) cacheada — tocável em qualquer navegador. */
  playback?: { url: string; mimeType?: string } | null;
  rawPayload?: any;
  [key: string]: any;
}

/** Linha do painel de busca: o bastante pra listar e pular, sem a mensagem toda. */
export interface MessageSearchResult {
  id: string;
  conversationId: string;
  direction: 'INBOUND' | 'OUTBOUND';
  createdAt: string;
  providerTimestamp: string | null;
  senderName: string | null;
  snippet: string;
  /** Atendimento de onde veio — null quando é da conversa aberta. */
  conversation: ConversationBrief | null;
  isCurrentConversation: boolean;
}

/** Cabeçalho de um atendimento anterior — vira a divisória no timeline. */
export interface ConversationBrief {
  protocol: string | null;
  channelName: string;
  startedAt: string;
}

export interface ContactHistoryAvailability {
  previousConversations: number;
  oldestAt: string | null;
  /** Atendimentos que existem mas o usuário não pode ver por permissão de canal. */
  hiddenByChannelAccess: number;
}

/** Quanto histórico importado da Umbler existe para o cliente desta conversa. */
export interface UmblerHistoryAvailability {
  conversations: number;
  messages: number;
  oldestAt: string | null;
  newestAt: string | null;
}

/** Mensagem do arquivo da Umbler — só leitura, fora do cache de mensagens. */
export interface UmblerMessage {
  id: string;
  conversationId: string;
  sentAt: string;
  /** 'Contact' = cliente; 'Member' e 'Bot' = nosso lado. */
  origin: 'Contact' | 'Member' | 'Bot' | string;
  /** Tipos da Umbler: Text, Audio, Image, Video, File, Sticker, ButtonReply… */
  type: string;
  text: string;
  author: string | null;
  /** URL pública absoluta (S3) — não passa pela API. */
  file: { url: string; name: string | null; mimeType: string | null } | null;
  isPrivate: boolean;
}

/** Cabeçalho de uma conversa da Umbler — vira a divisória no arquivo. */
export interface UmblerConversationBrief {
  channelName: string;
  sectorName: string | null;
  contactName: string | null;
  startedAt: string | null;
  tags: string[];
  attendants: string[];
}

export interface UmblerHistoryPage {
  /** Em ordem cronológica (mais antiga primeiro). */
  messages: UmblerMessage[];
  hasMore: boolean;
  conversations: Record<string, UmblerConversationBrief>;
}

export interface Message {
  id: string;
  conversationId: string;
  direction: 'INBOUND' | 'OUTBOUND';
  type: string;
  content: Record<string, any>;
  externalId: string | null;
  status: string;
  /** Motivo do erro quando status=FAILED. Vem direto do provider WhatsApp.
   *  Ex.: "Re-engagement message" = janela 24h expirada → precisa template. */
  failedReason?: string | null;
  senderName: string | null;
  senderId: string | null;
  sender: MessageSender | null;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  createdAt: string;
  metadata?: MessageMetadata | null;
  /** Quando setado, mensagem foi deletada pra todos. UI renderiza placeholder. */
  revokedAt?: string | null;
  revokedBy?: string | null;
  /** true = provider confirmou delete (cliente final viu sumir).
   *  false = só sumiu no nosso lado (provider não suportou). */
  revokeSucceededRemote?: boolean | null;
}

export interface PaginatedResponse<T> {
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

/** Abas de atendimento da lista de conversas. */
export type ConversationTab = 'waiting' | 'inbox' | 'closed';

/** Contagem por aba retornada por GET /conversations/tab-counts. */
export interface TabCounts {
  /** Esperando — cliente aguardando resposta humana. */
  waiting: number;
  /** Caixa de entrada — já respondido por humano. */
  inbox: number;
  /** Finalizados — encerrados. */
  closed: number;
}

export interface AiSummary {
  summary: string | null;
  sentiment: 'satisfeito' | 'neutro' | 'irritado' | null;
  generatedAt: string | null;
  cached: boolean;
  tooShort?: boolean;
  objection: string | null;
  replies: string[];
}

export const inboxService = {
  async getConversations(params?: Record<string, string>): Promise<{
    conversations: Conversation[];
    pagination: any;
  }> {
    const { data } = await api.get('/conversations', { params });
    return data.data;
  },

  async getConversation(id: string): Promise<Conversation> {
    const { data } = await api.get(`/conversations/${id}`);
    return data.data;
  },

  async getAiSummary(conversationId: string, refresh = false): Promise<AiSummary> {
    const { data } = await api.get(`/conversations/${conversationId}/ai-summary`, {
      params: refresh ? { refresh: '1' } : undefined,
    });
    return data.data;
  },

  async getMessages(conversationId: string, page = 1, limit = 50): Promise<{
    messages: Message[];
    pagination: any;
  }> {
    const { data } = await api.get('/messages', {
      params: { conversationId, page, limit },
    });
    return data.data;
  },

  /** Mensagens anteriores à âncora — o "rolar pra cima" do chat. */
  async getOlderMessages(
    conversationId: string,
    beforeMessageId: string,
    limit = 50,
  ): Promise<{ messages: Message[]; hasMore: boolean }> {
    const { data } = await api.get('/messages', {
      params: { conversationId, before: beforeMessageId, limit },
    });
    return data.data;
  },

  /**
   * Quantos atendimentos anteriores este cliente tem. Chamada só quando o
   * histórico da conversa atual acaba — é o que decide se o botão aparece.
   */
  async getContactHistoryAvailability(
    conversationId: string,
  ): Promise<ContactHistoryAvailability> {
    const { data } = await api.get('/messages/contact-history/availability', {
      params: { conversationId },
    });
    return data.data;
  },

  /** Mensagens anteriores atravessando os atendimentos anteriores do cliente. */
  async getContactHistoryOlder(
    conversationId: string,
    beforeMessageId: string,
    limit = 50,
  ): Promise<{
    messages: Message[];
    hasMore: boolean;
    conversations: Record<string, ConversationBrief>;
  }> {
    const { data } = await api.get('/messages/contact-history', {
      params: { conversationId, before: beforeMessageId, limit },
    });
    return data.data;
  },

  /** Quanto arquivo da Umbler o cliente tem — decide se o botão aparece. */
  async getUmblerHistoryAvailability(
    conversationId: string,
  ): Promise<UmblerHistoryAvailability> {
    const { data } = await api.get('/messages/contact-history/umbler/availability', {
      params: { conversationId },
    });
    return data.data;
  },

  /**
   * Uma página do arquivo da Umbler. Sem cursor vem a mais recente; pra ir
   * mais pra trás passa `sentAt` e `id` da mais antiga já carregada.
   */
  async getUmblerHistory(
    conversationId: string,
    cursor: { beforeAt: string; beforeId: string } | null,
    limit = 50,
  ): Promise<UmblerHistoryPage> {
    const { data } = await api.get('/messages/contact-history/umbler', {
      params: { conversationId, ...(cursor ?? {}), limit },
    });
    return data.data;
  },

  /**
   * Histórico do cliente em PDF. Vem como blob pela camada autenticada — um
   * `<a href>` direto voltaria 401, porque o token vai no header.
   */
  async downloadTranscript(
    conversationId: string,
  ): Promise<{ blob: Blob; fileName: string }> {
    const response = await api.get(`/conversations/${conversationId}/transcript.pdf`, {
      responseType: 'blob',
    });
    const disposition = String(response.headers['content-disposition'] ?? '');
    const match = disposition.match(/filename="([^"]+)"/);
    return {
      blob: response.data as Blob,
      fileName: match?.[1] || 'historico-do-cliente.pdf',
    };
  },

  /** Janela em volta de uma mensagem — destino do "pular até" da busca. */
  async getMessageWindow(
    conversationId: string,
    anchorId: string,
  ): Promise<{
    messages: Message[];
    hasOlder: boolean;
    isAtEnd: boolean;
    conversations?: Record<string, ConversationBrief>;
  }> {
    const { data } = await api.get('/messages/window', {
      params: { conversationId, anchorId },
    });
    return data.data;
  },

  /** Busca por conteúdo dentro da conversa. */
  async searchMessages(
    conversationId: string,
    q: string,
  ): Promise<{ messages: MessageSearchResult[] }> {
    const { data } = await api.get('/messages/search', {
      params: { conversationId, q },
    });
    return data.data;
  },

  async sendMessage(payload: {
    conversationId: string;
    type: string;
    content: Record<string, any>;
    /** ID interno da Message respondida — backend resolve externalId. */
    replyToMessageId?: string;
    /** Sai sem a assinatura do vendedor — o backend só aceita de ADM/Owner. */
    unsigned?: boolean;
  }): Promise<Message> {
    const { data } = await api.post('/messages', payload);
    return data.data;
  },

  /**
   * Reage a uma mensagem com um emoji. Rota própria porque no backend a reação
   * NÃO passa pelo caminho de envio normal — reagir não pode reatribuir a
   * conversa nem desligar a IA.
   */
  async reactToMessage(messageId: string, emoji: string): Promise<Message> {
    const { data } = await api.post(`/messages/${messageId}/react`, { emoji });
    return data.data;
  },

  /**
   * Envia um template aprovado (HSM) — único jeito de escrever quando a janela
   * de 24h do WhatsApp Cloud API fechou. `content` já vem montado pelo picker
   * ({ name, language, components }).
   */
  async sendTemplateMessage(
    conversationId: string,
    content: Record<string, any>,
  ): Promise<Message> {
    return this.sendMessage({
      conversationId,
      type: 'TEMPLATE',
      content,
    });
  },

  /**
   * Deleta mensagem pra todos. Tenta propagar pro provider. Resposta indica
   * se o provider aceitou (cliente final viu sumir) ou se foi só local.
   */
  async revokeMessage(messageId: string): Promise<{
    messageId: string;
    revokedAt: string;
    revokedBy: string;
    succeededRemote: boolean;
    remoteError: string | null;
  }> {
    const { data } = await api.delete(`/messages/${messageId}`);
    return data.data ?? data;
  },

  async assignToMe(conversationId: string): Promise<Conversation> {
    const { data } = await api.post(`/conversations/${conversationId}/assign-me`);
    return data.data;
  },

  /**
   * Atribui (ou desatribui com null) a conversa pra um user da org.
   * Usa o endpoint genérico de update que aceita assignedToId.
   */
  async assignTo(
    conversationId: string,
    assignedToId: string | null,
  ): Promise<Conversation> {
    const { data } = await api.patch(`/conversations/${conversationId}`, {
      assignedToId,
    });
    return data.data;
  },

  /**
   * Transfere o cliente pra outro atendente de propósito. Diferente do
   * assignTo genérico, registra uma mensagem SYSTEM no thread e aceita motivo.
   */
  async transfer(
    conversationId: string,
    toUserId: string,
    reason?: string,
  ): Promise<Conversation> {
    const { data } = await api.post(`/conversations/${conversationId}/transfer`, {
      toUserId,
      reason: reason?.trim() || undefined,
    });
    return data.data;
  },

  /** Vendedores incluídos na conversa (conversa compartilhada). */
  async listParticipants(conversationId: string): Promise<ConversationParticipant[]> {
    const { data } = await api.get(`/conversations/${conversationId}/participants`);
    return data.data;
  },

  /** Inclui outro vendedor: ele vê e responde, o dono não muda. */
  async addParticipant(
    conversationId: string,
    userId: string,
  ): Promise<ConversationParticipant[]> {
    const { data } = await api.post(`/conversations/${conversationId}/participants`, {
      userId,
    });
    return data.data;
  },

  /** Tira um vendedor da conversa (ou a própria pessoa sai). */
  async removeParticipant(conversationId: string, userId: string): Promise<void> {
    await api.delete(`/conversations/${conversationId}/participants/${userId}`);
  },

  async closeConversation(conversationId: string): Promise<Conversation> {
    const { data } = await api.post(`/conversations/${conversationId}/close`);
    return data.data;
  },

  async markAsRead(
    conversationId: string,
    lastReadMessageId?: string,
  ): Promise<{ ok: boolean; lastReadAt: string }> {
    const { data } = await api.post(`/conversations/${conversationId}/read`, {
      lastReadMessageId,
    });
    return data.data ?? data;
  },

  async markAsUnread(
    conversationId: string,
  ): Promise<{ ok: boolean; unreadCount: number }> {
    const { data } = await api.post(`/conversations/${conversationId}/unread`);
    return data.data ?? data;
  },

  async reopenConversation(conversationId: string): Promise<Conversation> {
    const { data } = await api.post(`/conversations/${conversationId}/reopen`);
    return data.data;
  },

  async syncConversation(
    conversationId: string,
  ): Promise<{ imported: number; fetched: number; syncedAt: string }> {
    const { data } = await api.post(`/conversations/${conversationId}/sync`, {});
    return data.data;
  },

  async toggleAi(
    conversationId: string,
    enabled: boolean | null,
  ): Promise<Conversation> {
    const { data } = await api.patch(`/conversations/${conversationId}/ai`, {
      enabled,
    });
    return data.data ?? data;
  },

  async engageAi(
    conversationId: string,
  ): Promise<{ engaged: boolean; reason?: string }> {
    const { data } = await api.post(
      `/conversations/${conversationId}/ai/engage`,
    );
    return data.data ?? data;
  },

  async setActiveAgent(
    conversationId: string,
    agentId: string,
  ): Promise<{ engaged: boolean; reason?: string; agentName?: string }> {
    const { data } = await api.post(
      `/conversations/${conversationId}/ai/set-agent`,
      { agentId },
    );
    return data.data ?? data;
  },

  async getStatusCounts(): Promise<Record<string, number>> {
    const { data } = await api.get('/conversations/counts');
    return data.data;
  },

  /** Contagem das abas de atendimento (Esperando / Caixa de entrada / Finalizados). */
  async getTabCounts(channelId?: string | null): Promise<TabCounts> {
    const { data } = await api.get('/conversations/tab-counts', {
      params: channelId ? { channelId } : undefined,
    });
    return data.data;
  },

  async bulkClose(ids: string[]): Promise<void> {
    await Promise.allSettled(ids.map((id) => api.post(`/conversations/${id}/close`)));
  },

  async bulkAssignToMe(ids: string[]): Promise<void> {
    await Promise.allSettled(ids.map((id) => api.post(`/conversations/${id}/assign-me`)));
  },

  async bulkReopen(ids: string[]): Promise<void> {
    await Promise.allSettled(ids.map((id) => api.post(`/conversations/${id}/reopen`)));
  },

  async bulkSetAi(ids: string[], enabled: boolean | null): Promise<void> {
    await Promise.allSettled(
      ids.map((id) => api.patch(`/conversations/${id}/ai`, { enabled })),
    );
  },

  async bulkEngageAi(ids: string[]): Promise<void> {
    await Promise.allSettled(
      ids.map((id) => api.post(`/conversations/${id}/ai/engage`)),
    );
  },

  async updateConversation(
    conversationId: string,
    patch: { subject?: string | null },
  ): Promise<Conversation> {
    const { data } = await api.patch(`/conversations/${conversationId}`, patch);
    return data.data ?? data;
  },

  async renameContact(contactId: string, name: string): Promise<void> {
    await api.patch(`/contacts/${contactId}`, { name });
  },

  async archive(conversationId: string): Promise<Conversation> {
    const { data } = await api.post(`/conversations/${conversationId}/archive`);
    return data.data;
  },

  async unarchive(conversationId: string): Promise<Conversation> {
    const { data } = await api.post(`/conversations/${conversationId}/unarchive`);
    return data.data;
  },

  /** Move a conversa entre as abas Esperando / Caixa de entrada.
   *  waiting=true → "Colocar no esperando"; false → "Retirar do esperando". */
  async setWaiting(conversationId: string, waiting: boolean): Promise<Conversation> {
    const { data } = await api.post(
      `/conversations/${conversationId}/${waiting ? 'waiting' : 'unwaiting'}`,
    );
    return data.data;
  },

  async resolveMediaUrl(messageId: string): Promise<{ url: string; mimeType?: string }> {
    const { data } = await api.get(`/messages/${messageId}/media`);
    const result = data.data as { url: string; mimeType?: string };
    return { ...result, url: toAbsoluteApiUrl(result.url) ?? result.url };
  },

  /**
   * URL de playback (AAC/M4A) tocável em qualquer navegador. As voice notes do
   * WhatsApp são OGG/Opus, que o Safari/iOS não decodifica; o backend transcoda
   * pra M4A na primeira chamada e cacheia. Usada pelo player em vez do mediaUrl
   * cru.
   *
   * Se a URL vier relativa (APP_URL não configurado no servidor) resolvemos
   * contra a origem da própria API que o client já conhece — o <audio> precisa
   * de URL absoluta senão o browser tenta baixar do host do web → 404.
   */
  async getPlaybackUrl(messageId: string): Promise<{ url: string; mimeType?: string }> {
    const { data } = await api.get(`/messages/${messageId}/playback`);
    const result = data.data as { url: string; mimeType?: string };
    return { ...result, url: toAbsoluteApiUrl(result.url) ?? result.url };
  },

  async transcribeAudio(messageId: string, force = false): Promise<TranscriptionResult> {
    // NOTE: body must be {} (not null) — express.json({ strict: true }) rejects
    // literal "null" with "Unexpected token 'n', \"null\" is not valid JSON".
    const { data } = await api.post(`/messages/${messageId}/transcribe`, {}, {
      params: force ? { force: 'true' } : undefined,
    });
    return data.data;
  },

  /**
   * Sobe áudio (gravado no app ou anexado do dispositivo). O backend transcoda
   * pra MP3 — é o único formato que todo provedor entrega sem engasgar.
   */
  async uploadAudio(
    blob: Blob,
    filename = 'audio.webm',
    /** 0..1 conforme os bytes sobem — alimenta a barra do compositor. */
    onProgress?: (ratio: number) => void,
  ): Promise<{
    url: string;
    mimeType: string;
    size: number;
  }> {
    const form = new FormData();
    form.append('file', blob, filename);
    const { data } = await api.post('/messages/uploads/audio', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      // Um áudio longo estoura o timeout default de 15s do client.
      timeout: 120000,
      onUploadProgress: onProgress
        ? (e) => {
            const total = e.total || blob.size;
            if (total > 0) onProgress(Math.min(1, e.loaded / total));
          }
        : undefined,
    });
    return data.data;
  },

  async sendAudioMessage(conversationId: string, blob: Blob): Promise<Message> {
    const upload = await this.uploadAudio(blob);
    return this.sendMessage({
      conversationId,
      type: 'AUDIO',
      content: {
        mediaUrl: upload.url,
        mimeType: upload.mimeType,
        fileSize: upload.size,
      },
    });
  },

  async uploadMedia(
    file: File,
    /** 0..1 conforme os bytes sobem — alimenta a barra do compositor. */
    onProgress?: (ratio: number) => void,
  ): Promise<{
    url: string;
    mimeType: string;
    size: number;
    filename: string;
  }> {
    const form = new FormData();
    form.append('file', file, file.name);
    const { data } = await api.post('/messages/uploads/media', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      // Upload de arquivo grande estoura o timeout default de 15s do client.
      timeout: 120000,
      onUploadProgress: onProgress
        ? (e) => {
            const total = e.total || file.size;
            if (total > 0) onProgress(Math.min(1, e.loaded / total));
          }
        : undefined,
    });
    return data.data;
  },

  /**
   * Anexo do chat (clipe de papel): sobe o arquivo e envia como
   * IMAGE/VIDEO/AUDIO/DOCUMENT conforme o mime.
   *
   * Áudio tem caminho próprio: vai para `/uploads/audio`, que transcoda pra
   * MP3. Sem isso o `.m4a` do iPhone ou o `.wav` do Windows subiriam crus e a
   * Meta recusaria o formato — o anexo não chegava ao cliente.
   */
  async sendMediaMessage(
    conversationId: string,
    file: File,
    caption?: string,
    onProgress?: (ratio: number) => void,
  ): Promise<Message> {
    if (isAudioMime(file.type)) {
      return this.sendAudioFile(conversationId, file, caption, onProgress);
    }
    const upload = await this.uploadMedia(file, onProgress);
    const mime = upload.mimeType || file.type || '';
    return this.sendMessage({
      conversationId,
      type: messageTypeForMime(mime),
      content: {
        mediaUrl: upload.url,
        mimeType: mime,
        fileSize: upload.size,
        fileName: upload.filename || file.name,
        ...(caption ? { caption } : {}),
      },
    });
  },

  /**
   * Áudio anexado do dispositivo. Nenhum provedor aceita legenda em áudio, e
   * engolir o texto do operador em silêncio seria pior — então a legenda vai
   * como mensagem de texto logo depois.
   */
  async sendAudioFile(
    conversationId: string,
    file: File,
    caption?: string,
    onProgress?: (ratio: number) => void,
  ): Promise<Message> {
    const upload = await this.uploadAudio(file, file.name, onProgress);
    const message = await this.sendMessage({
      conversationId,
      type: 'AUDIO',
      content: {
        mediaUrl: upload.url,
        mimeType: upload.mimeType,
        fileSize: upload.size,
        fileName: file.name,
      },
    });
    if (caption) {
      await this.sendMessage({
        conversationId,
        type: 'TEXT',
        content: { text: caption },
      });
    }
    return message;
  },

  /**
   * Envia um arquivo já hospedado na Biblioteca de Arquivos (sem re-upload).
   * Infere IMAGE/VIDEO/AUDIO/DOCUMENT do mime.
   */
  async sendLibraryMedia(
    conversationId: string,
    asset: { url: string; mimeType: string; size: number; filename: string },
  ): Promise<Message> {
    const mime = asset.mimeType || '';
    const type = messageTypeForMime(mime);
    return this.sendMessage({
      conversationId,
      type,
      content: {
        mediaUrl: asset.url,
        mimeType: mime,
        fileSize: asset.size,
        fileName: asset.filename,
      },
    });
  },
};
