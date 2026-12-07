'use client';

import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { controlCls } from '@/components/ui/control';
import { EvolutionLicenseNotice } from './evolution-license-notice';

export const EVOLUTION_CREATE_FORM_ID = 'create-channel-evolution';

const schema = z.object({
  name: z.string().trim().min(1, 'Dê um nome para o canal'),
});

type FormData = z.infer<typeof schema>;

interface EvolutionCreateFormProps {
  onSubmit: (name: string) => void;
}

/** Primeira etapa do canal de Grupos VIP: só o nome. O QR vem logo depois. */
export function EvolutionCreateForm({ onSubmit }: EvolutionCreateFormProps) {
  const inputId = useId();
  const form = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: { name: '' } });
  const error = form.formState.errors.name?.message;

  return (
    <form
      id={EVOLUTION_CREATE_FORM_ID}
      onSubmit={form.handleSubmit((data) => onSubmit(data.name))}
      className="space-y-4"
    >
      <div className="space-y-1.5">
        <label htmlFor={inputId} className="block text-sm font-medium text-foreground">
          Nome do canal
        </label>
        <input
          id={inputId}
          placeholder="Ex.: Grupos VIP Orlando"
          aria-invalid={error ? true : undefined}
          className={`${controlCls} w-full`}
          {...form.register('name')}
        />
        {error && <p className="text-xs text-urgent-ink">{error}</p>}
      </div>
      <p className="text-sm text-muted-foreground">
        Depois de criar, aparece um QR Code para você ler com o celular do número dos grupos.
      </p>
      <EvolutionLicenseNotice />
    </form>
  );
}
