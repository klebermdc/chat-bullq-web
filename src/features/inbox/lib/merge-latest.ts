import { statusDaTela } from './message-status';

type MergeableMessage = {
  id: string;
  externalId: string | null;
  createdAt: string;
  status?: string;
};

function sameMessage(a: MergeableMessage, b: MergeableMessage): boolean {
  return a.id === b.id || (!!a.externalId && !!b.externalId && a.externalId === b.externalId);
}

function shallowEqual(a: object, b: object): boolean {
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => (a as any)[k] === (b as any)[k]);
}

/**
 * Junta a página mais recente do servidor no que o chat já tem carregado.
 *
 * É o backfill de quando o socket perde um `message:new` (aba em segundo
 * plano, notebook dormindo, token vencido na reconexão, deploy). Diferente de
 * um refetch, NÃO substitui a lista — o histórico que o usuário foi buscar
 * rolando pra cima continua lá. Mensagens novas entram em ordem cronológica;
 * as que já existem recebem a cópia do servidor (status atualizado).
 *
 * O STATUS é um recurso COMPARTILHADO e DISPUTADO (134º caminho): o BANCO já
 * lê a REGRA (o `status` nunca regride) e o EVENTO (`message:status`) publica
 * o RESULTADO. O BACKFILL é o TERCEIRO consumidor do status na TELA — e o
 * ÚNICO dos três que ainda NÃO lia a REGRA: ele fazia `{...cached, ...incoming}`
 * e a cópia do SERVIDOR (um snapshot do banco tirado no instante da requisição)
 * escrevia por cima do status que a tela JÁ mostrava.
 *
 * A janela é REAL e o efeito é visível: o backfill roda a cada 60 s
 * (`BACKFILL_POLL_MS`) e a cada `focus`/`visibilitychange`/`online`; o recibo
 * da Meta (`delivered`/`read`) chega pelo socket em processo SEPARADO do
 * backfill, e a ordem de chegada NÃO é garantida. Quando o recibo chega
 * primeiro, a tela sobe para "entregue"/"lida" (pelo EVENTO) e o backfill
 * seguinte traz o snapshot ANTERIOR do banco e a tela volta para "enviado" —
 * o mesmo defeito que o 133º caminho corrigiu nos outros dois consumidores.
 *
 * REGRA DE FAMÍLIA: onde o BANCO lê a REGRA, o EVENTO lê o RESULTADO e a
 * TELA lê a REGRA — em TODOS os consumidores. Um caminho novo que mexe no
 * status da tela não pode escrever a sua própria cópia da regra.
 */
export function mergeLatestMessages<T extends MergeableMessage>(
  cached: T[],
  latest: T[],
): { messages: T[]; added: number } {
  let changed = false;
  const merged = [...cached];
  const fresh: T[] = [];

  for (const incoming of latest) {
    const idx = merged.findIndex((m) => sameMessage(m, incoming));
    if (idx === -1) {
      fresh.push(incoming);
      continue;
    }
    // O status da TELA (já com a REGRA aplicada) e o status do SERVIDOR são
    // o MESMO FATO lido em instantes diferentes: o banco é a fonte da
    // verdade, mas o snapshot do backfill pode ser mais VELHO que o recibo que
    // a tela já recebeu pelo socket. `statusDaTela` é a PORT EXATA da regra
    // da API (`resolveStatusAfterReceipt`): a prova de entrega (delivered/read)
    // DESFAZ o aviso de falha, o aviso de falha NÃO rebaixa quem já foi
    // entregue/lido, e fora das provas vale o mais avançado da ESCADA.
    const status = statusDaTela(merged[idx].status, incoming.status);
    const updated = {
      ...merged[idx],
      ...incoming,
      ...(status ? { status } : {}),
    };
    if (!shallowEqual(updated, merged[idx])) {
      merged[idx] = updated;
      changed = true;
    }
  }

  if (fresh.length === 0) return { messages: changed ? merged : cached, added: 0 };

  const all = [...merged, ...fresh].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  return { messages: all, added: fresh.length };
}
