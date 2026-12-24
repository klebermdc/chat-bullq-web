import type { PublicQuoteView, QuoteInstallments, QuoteItem } from '../types';
import { daysUntil, parseCalendarDay } from './quote-format';
import { itemKind } from './quote-item-kind';
import { quoteContactLinks, type QuoteContactLinks } from './whatsapp-link';

/**
 * Decide o que a página pública mostra. Regra do dono: bloco sem dado SOME —
 * nada de placeholder, "R$ 0" ou "a confirmar" na frente do cliente.
 */

export type TicketTone = 'teal' | 'violet';

export interface QuoteTicketEntry {
  item: QuoteItem;
  tone: TicketTone;
}

const TONES: TicketTone[] = ['teal', 'violet'];
const DAY_MS = 86_400_000;

function serialToIso(serial: number): string {
  return new Date(serial * DAY_MS).toISOString().slice(0, 10);
}

/** Por data de início; itens sem data vão para o fim, na ordem original. */
export function sortItemsByDate(items: readonly QuoteItem[]): QuoteItem[] {
  const key = (i: QuoteItem) => parseCalendarDay(i.startDate)?.serial ?? Number.POSITIVE_INFINITY;
  return [...items].sort((a, b) => key(a) - key(b));
}

function itemEndSerial(item: QuoteItem): number | null {
  const start = parseCalendarDay(item.startDate);
  if (!start) return null;
  const end = parseCalendarDay(item.endDate);
  return Math.max(start.serial, end?.serial ?? start.serial);
}

/** Cor do bilhete pela posição na página (alterna). */
export const toneAt = (index: number): TicketTone => TONES[index % TONES.length];

/** Bilhetes por data, alternando as cores. */
export function buildTickets(items: readonly QuoteItem[]): QuoteTicketEntry[] {
  return sortItemsByDate(items).map((item, index) => ({ item, tone: toneAt(index) }));
}

function cleanText(text: string | null | undefined): string | null {
  const trimmed = text?.trim();
  return trimmed ? trimmed : null;
}

function tripRange(items: readonly QuoteItem[]) {
  const starts = items.map((i) => parseCalendarDay(i.startDate)?.serial).filter((s): s is number => s !== undefined);
  const ends = items.map(itemEndSerial).filter((s): s is number => s !== null);
  if (starts.length === 0) return null;
  return { startDate: serialToIso(Math.min(...starts)), endDate: serialToIso(Math.max(...ends)) };
}

export interface CountdownTarget {
  /** aaaa-mm-dd */
  date: string;
  isFirstPark: boolean;
}

/** Dia do primeiro parque; sem ingresso com data, o primeiro dia da viagem. */
function countdownTarget(items: readonly QuoteItem[], tripStart: string): CountdownTarget {
  const parks = items.filter((i) => itemKind(i) === 'tickets');
  const serial = parseCalendarDay(sortItemsByDate(parks)[0]?.startDate)?.serial;
  return serial === undefined ? { date: tripStart, isFirstPark: false } : { date: serialToIso(serial), isFirstPark: true };
}

export interface QuotePresentation {
  isExpired: boolean;
  showPrices: boolean;
  countdownDays: number | null;
  countdownTarget: CountdownTarget | null;
  tripRange: { startDate: string; endDate: string } | null;
  people: { adults: number; children: number };
  payment: { pixTotal: number | null; installments: QuoteInstallments | null } | null;
  notes: string | null;
  contact: QuoteContactLinks | null;
}

/**
 * Composição do grupo (adultos e crianças) de UM item só.
 *
 * Antes, a contagem misturava itens: o máximo de adultos vinha de um item e o
 * máximo de crianças de outro. Quando os itens não tinham a mesma composição
 * (um item 4 adultos, outro 3 adultos + 1 criança), a soma dava 5 viajantes
 * para um grupo de 4 — foi o que a cliente viu na cotação 1620 ("4 pessoas no
 * total e não 5").
 *
 * Regra: vale o item que cobre mais gente; em empate, a composição que mais
 * se repete entre os itens empatados e, persistindo, a que tem mais crianças.
 */
export function quotePeople(items: readonly QuoteItem[]): { adults: number; children: number } {
  let best: { adults: number; children: number } | null = null;
  let bestTotal = -1;
  let bestCount = 0;

  for (const item of items) {
    const adults = Math.max(0, item.adults);
    const children = Math.max(0, item.children);
    const total = adults + children;
    if (total < bestTotal) continue;

    // Empate no total: conta quantos itens repetem esta composição.
    let repeated = 0;
    for (const other of items) {
      if (Math.max(0, other.adults) === adults && Math.max(0, other.children) === children) repeated += 1;
    }

    const better =
      total > bestTotal ||
      (total === bestTotal &&
        (repeated > bestCount || (repeated === bestCount && children > best!.children)));

    if (better) {
      best = { adults, children };
      bestTotal = total;
      bestCount = repeated;
    }
  }

  return best ?? { adults: 0, children: 0 };
}

export function presentQuote(view: PublicQuoteView, now: Date): QuotePresentation {
  const { quote } = view;
  const isExpired = view.status === 'EXPIRED';
  const range = tripRange(quote.items);
  const target = range ? countdownTarget(quote.items, range.startDate) : null;
  const days = target && !isExpired ? daysUntil(target.date, now) : null;
  const hasPayment = quote.pixTotal !== null || quote.installments !== null;
  return {
    isExpired,
    // Vencida continua mostrando os valores; o aviso no topo diz que precisam ser atualizados.
    showPrices: true,
    countdownDays: days !== null && days > 0 ? days : null,
    countdownTarget: target,
    tripRange: range,
    people: quotePeople(quote.items),
    payment: hasPayment ? { pixTotal: quote.pixTotal, installments: quote.installments } : null,
    notes: cleanText(quote.notes),
    contact: quoteContactLinks(view),
  };
}
