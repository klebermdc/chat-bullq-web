import { ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Aviso obrigatório para administradores (guardrail 6 da spec + licença da
 * Evolution API) e alerta de risco de banimento do número.
 */
export function EvolutionLicenseNotice({ className }: { className?: string }) {
  return (
    <div
      role="note"
      className={cn(
        'flex gap-3 rounded-xl border border-border bg-warning-wash p-3 text-sm text-warning-ink',
        className,
      )}
    >
      <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="space-y-1">
        <p className="font-medium">Grupos VIP usam uma conexão não oficial do WhatsApp</p>
        <p>
          Este canal usa a Evolution API (evolution-foundation/evolution-api), um programa de
          código aberto que conecta o WhatsApp pelo QR Code, sem ser o serviço oficial da Meta.
          O WhatsApp pode bloquear o número usado aqui.
        </p>
        <p className="font-medium">
          Use um chip só para os grupos. Nunca conecte o número oficial de atendimento.
        </p>
      </div>
    </div>
  );
}
