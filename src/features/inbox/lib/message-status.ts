/**
 * Tooltip humano pra cada status de mensagem.
 *
 * A API compõe o `failedReason` como `[code] title: message` (ver
 * `formatMetaError` no message-mapper), então o código numérico da Meta chega
 * inteiro até aqui. Casamos por CÓDIGO, não pelo texto em inglês — a Meta
 * reescreve as mensagens sem avisar, e o operador não deveria ler nenhuma
 * delas.
 */

/**
 * Códigos que valem uma explicação em português com a ação correspondente.
 * Só entram códigos documentados pela Meta e que o operador consegue agir em
 * cima; o resto degrada pro texto cru, que é melhor que sumir.
 */
const META_ERROR_HINTS: Readonly<Record<string, string>> = {
  '131047':
    'cliente sem mensagem há mais de 24h. Use um template aprovado pra reabrir a conversa.',
  '131049':
    'a Meta segurou a entrega por limite de marketing por cliente. Reenviar não adianta — o template precisa ser recategorizado como UTILITY.',
  '131050':
    'o cliente optou por não receber mensagens de marketing da empresa. Não insista, não vai chegar.',
  '132000':
    'as variáveis enviadas não batem com as do template. É erro de configuração — avise o time técnico.',
};

/** Extrai o `131049` de `[131049] Message Undeliverable: ...`. */
function metaErrorCode(reason: string): string | undefined {
  return /^\[(\d+)\]/.exec(reason)?.[1];
}

function failureTooltip(failedReason?: string | null): string {
  if (!failedReason) return 'Falhou ao enviar';

  const code = metaErrorCode(failedReason);
  const hint = code ? META_ERROR_HINTS[code] : undefined;
  if (hint) return `Falhou: ${hint}`;

  // Mensagens anteriores à API #154 não têm o `[code]` no motivo. A janela de
  // 24h era detectada pelo texto e continua sendo, pro histórico não regredir.
  if (/re-?engagement/i.test(failedReason)) {
    return `Falhou: ${META_ERROR_HINTS['131047']}`;
  }

  return `Falhou: ${failedReason}`;
}

/**
 * A ESCADA do status: o status NUNCA regride
 * (QUEUED -> SENT -> DELIVERED -> READ).
 *
 * Esta e a MESMA ordem do helper COMPARTILHADO da API
 * (`src/common/utils/message-status-lock.ts` -> `statusMaisAvancado`, PR #524).
 * Os dois lados precisam ler a MESMA ordem: dois lugares com a mesma ordem
 * divergem e viram perda de dado (30º caminho da família).
 */
const ORDEM: Readonly<Record<string, number>> = {
  QUEUED: 0,
  SENT: 1,
  DELIVERED: 2,
  READ: 3,
  FAILED: 4,
};

/** `delivered`/`read` são PROVA de entrega; `failed` é um AVISO do provedor. */
const eProva = (status: string) => status === 'DELIVERED' || status === 'READ';

/** O valor do payload é um status de mensagem válido? */
export function ehStatusDeMensagem(valor: unknown): valor is string {
  return typeof valor === 'string' && Object.prototype.hasOwnProperty.call(ORDEM, valor);
}

/**
 * O status que a TELA deve mostrar depois de receber um EVENTO.
 *
 * É a PORT EXATA da regra que a API aplica no BANCO
 * (`resolveStatusAfterReceipt`, no mesmo helper compartilhado):
 * - a PROVA de entrega (delivered/read) DESFAZ o aviso de falha (117º caminho);
 * - o aviso de falha NÃO rebaixa quem já foi entregue/lido (117º caminho);
 * - fora das provas, vale o mais avançado da ESCADA (124º caminho).
 *
 * SEM ISSO a TELA mente. O BANCO nunca regride (a ESCADA mora no helper, dentro
 * da TRAVA) e o EVENTO já publica o que o BANCO gravou (131º e 132º caminhos),
 * mas os DOIS eventos da MESMA mensagem — o do ENVIO e o do RECIBO — são
 * gravados e publicados por PROCESSOS diferentes e NÃO têm ordem garantida.
 * Sem a REGRA, o último a chegar escrevia por cima, mesmo com um status MENOR:
 * a tela voltava para "enviado" numa mensagem que o cliente já tinha lido.
 *
 * O valor inválido (payload sem status, ou de outro formato) NÃO entra: a TELA
 * não inventa status — ela só aplica a REGRA sobre o que já existe.
 */
export function statusDaTela(atual: unknown, novo: unknown): string | undefined {
  const a = ehStatusDeMensagem(atual) ? atual : undefined;
  const n = ehStatusDeMensagem(novo) ? novo : undefined;

  if (!n) return a;
  if (!a) return n;

  // A PROVA que chega pelo evento DESFAZ o aviso de falha que a tela mostrava.
  if (eProva(n)) {
    // Entre as DUAS provas, vale a mais forte (READ > DELIVERED).
    return eProva(a) && ORDEM[a] > ORDEM[n] ? a : n;
  }
  // O aviso de falha NÃO rebaixa quem já foi entregue/lido.
  if (eProva(a)) return a;
  // Fora das provas, vale o mais avançado da ESCADA (FAILED é o aviso do provedor).
  return ORDEM[n] >= ORDEM[a] ? n : a;
}

/**
 * Aplica na LISTA de mensagens da tela o status que o EVENTO (`message:status`)
 * trouxe - e é a lista que vai para o cache da tela.
 *
 * O `message:status` nomeia as mensagens pelo `messageId` (o RECIBO) ou pelo
 * `messageIds` (a marca d'água do Instagram, que nomeia várias de uma vez).
 *
 * É o PONTO onde o dado é GRAVADO na tela: o spec passa por aqui, e não só
 * pela regra (133º caminho).
 */
export function aplicaStatusEvento<T extends { id: string; status?: string }>(
  mensagens: T[],
  ids: string[],
  status: unknown,
): T[] {
  if (ids.length === 0) return mensagens;
  return mensagens.map((m) => {
    if (!ids.includes(m.id)) return m;
    const novo = statusDaTela(m.status, status);
    return novo ? ({ ...m, status: novo } as T) : m;
  });
}

export function statusTooltip(
  status: string,
  failedReason?: string | null,
): string {
  switch (status) {
    case 'QUEUED':
      return 'Enviando…';
    case 'SENT':
      return 'Enviado pro provedor';
    case 'DELIVERED':
      return 'Entregue ao destinatário';
    case 'READ':
      return 'Lida';
    case 'FAILED':
      return failureTooltip(failedReason);
    default:
      return status;
  }
}
