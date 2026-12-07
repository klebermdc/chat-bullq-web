'use client';

import { Copy, ExternalLink, ShoppingCart } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Carrinho que a Aline montou na loja ao transferir. Só a equipe vê: o
 * vendedor confere, ajusta se precisar e manda o link ao cliente.
 * Espelha o `cart`/`cartError` gravado nos args do transferToHuman (API).
 */
export interface HandoffCart {
  url: string;
  cashTotal: number;
  cardTotal: number;
  maxInstallments: number;
  lines: string[];
  skipped: string[];
  builtAt: string;
}

type ParsedCart = { kind: 'built'; cart: HandoffCart } | { kind: 'error'; message: string };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');

function isHandoffCart(v: unknown): v is HandoffCart {
  if (typeof v !== 'object' || v === null) return false;
  const c = v as Record<string, unknown>;
  return (
    typeof c.url === 'string' &&
    c.url.startsWith('https://') &&
    isNum(c.cashTotal) &&
    isNum(c.cardTotal) &&
    isNum(c.maxInstallments) &&
    isStrings(c.lines) &&
    isStrings(c.skipped)
  );
}

export function parseHandoffCart(args: Record<string, unknown> | undefined): ParsedCart | null {
  if (isHandoffCart(args?.cart)) return { kind: 'built', cart: args.cart };
  const error = args?.cartError;
  if (typeof error === 'string' && error.trim()) return { kind: 'error', message: error.trim() };
  return null;
}

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

async function copyLink(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast.success('Link do carrinho copiado');
  } catch {
    toast.error('Não foi possível copiar o link');
  }
}

export function HandoffCartPanel({ args }: { args: Record<string, unknown> | undefined }) {
  const parsed = parseHandoffCart(args);
  if (!parsed) return null;

  if (parsed.kind === 'error') {
    return (
      <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground">
        <ShoppingCart aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {parsed.message}
      </p>
    );
  }

  const { cart } = parsed;
  const installment = cart.maxInstallments > 1 ? ` · ${cart.maxInstallments}x de ${brl(cart.cardTotal / cart.maxInstallments)}` : '';
  return (
    <div className="mt-3 rounded-lg border border-border bg-card/70 p-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <ShoppingCart aria-hidden="true" className="h-3.5 w-3.5" />
        Carrinho sugerido pela Aline — confira antes de enviar
      </p>
      <p className="mt-1.5 text-sm font-medium text-foreground">
        PIX {brl(cart.cashTotal)}
        <span className="font-normal text-muted-foreground">
          {' '}· cartão {brl(cart.cardTotal)}
          {installment}
        </span>
      </p>
      <ul className="mt-1 space-y-0.5 text-xs text-foreground">
        {cart.lines.map((line) => (
          <li key={line}>• {line}</li>
        ))}
      </ul>
      {cart.skipped.length > 0 && (
        <p className="mt-1.5 text-xs text-warning-ink">Ficou de fora: {cart.skipped.join('; ')}</p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <a
          href={cart.url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'gap-1.5')}
        >
          <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
          Abrir carrinho
        </a>
        <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={() => void copyLink(cart.url)}>
          <Copy aria-hidden="true" className="h-3.5 w-3.5" />
          Copiar link
        </Button>
      </div>
    </div>
  );
}
