'use client';

import { useEffect, useRef, useState, type ClipboardEvent } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { controlCls } from '@/components/ui/control';
import { getErrorMessage } from '@/lib/errors';
import {
  ACCEPTED_IMAGE_TYPES,
  CENTRAL_PRIORITY_OPTIONS,
  DEFAULT_PRIORITY,
  DESCRIPTION_MAX,
  TITLE_MAX,
  imageFromClipboard,
  isDescriptionValid,
  isSafeLink,
  isTitleValid,
  validateImage,
  type CentralTicketPriority,
} from '../lib/central-ticket-form';
import { centralTicketsService, type CreateCentralTicketResult } from '../services/central-tickets.service';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Tela em que a pessoa estava (vai junto para a Central). */
  pagina?: string;
}

function showCreated(res: CreateCentralTicketResult) {
  toast.success(`${res.codigo} aberto na Central`, {
    ...(isSafeLink(res.link)
      ? {
          action: {
            label: 'Ver chamado',
            onClick: () => window.open(res.link, '_blank', 'noopener,noreferrer'),
          },
        }
      : {}),
  });
  if (res.anexoFalhou) {
    toast.warning(`Não consegui anexar o print ao ${res.codigo}. Se precisar, mande o print para a equipe.`);
  }
}

/** Colaborador abre um chamado na Central de Chamados sem sair do Sendtur. */
export function OpenCentralTicketDialog({ open, onClose, pagina }: Props) {
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [prioridade, setPrioridade] = useState<CentralTicketPriority>(DEFAULT_PRIORITY);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTitulo('');
    setDescricao('');
    setPrioridade(DEFAULT_PRIORITY);
    setArquivo(null);
    setFileError(null);
  }, [open]);

  const pickFile = (file: File | null) => {
    if (!file) return;
    const error = validateImage(file);
    setFileError(error);
    setArquivo(error ? null : file);
  };

  const removeFile = () => {
    setArquivo(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const image = imageFromClipboard(e.clipboardData?.items);
    if (!image) return;
    e.preventDefault();
    pickFile(image);
  };

  const canSubmit = isTitleValid(titulo) && isDescriptionValid(descricao) && !busy;
  const isDirty = titulo.trim() !== '' || descricao.trim() !== '' || arquivo !== null;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    try {
      const res = await centralTicketsService.create({ titulo, descricao, prioridade, pagina, arquivo });
      onClose();
      showCreated(res);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Não foi possível abrir o chamado na Central'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={!isDirty}
      size="lg"
      title="Abrir chamado"
      description="Vai para a Central de Chamados. A equipe recebe na hora e te retorna."
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="button" onClick={submit} disabled={!canSubmit} loading={busy}>
            Abrir chamado
          </Button>
        </>
      }
    >
      <div className="space-y-4" onPaste={onPaste}>
        <div className="space-y-1.5">
          <label htmlFor="central-ticket-title" className="text-sm font-medium text-foreground">
            Título
          </label>
          <input
            id="central-ticket-title"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            maxLength={TITLE_MAX}
            placeholder="Ex.: Não consigo enviar áudio no Inbox"
            className={`${controlCls} w-full`}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="central-ticket-description" className="text-sm font-medium text-foreground">
            O que aconteceu?
          </label>
          <textarea
            id="central-ticket-description"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            rows={6}
            maxLength={DESCRIPTION_MAX}
            placeholder="O que aconteceu, onde (tela, cliente, conversa), desde quando e qual o impacto no seu trabalho."
            className={`${controlCls} h-auto w-full resize-y py-2`}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="central-ticket-priority" className="text-sm font-medium text-foreground">
            Prioridade
          </label>
          <select
            id="central-ticket-priority"
            value={prioridade}
            onChange={(e) => setPrioridade(e.target.value as CentralTicketPriority)}
            className={`${controlCls} w-full sm:w-48`}
          >
            {CENTRAL_PRIORITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <span className="text-sm font-medium text-foreground">Print (opcional)</span>
          <input
            id="central-ticket-file"
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_IMAGE_TYPES.join(',')}
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            className="sr-only"
          />
          {arquivo ? (
            <div className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <ImagePlus aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{arquivo.name || 'imagem colada'}</span>
              <button
                type="button"
                onClick={removeFile}
                aria-label="Remover print"
                className="flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
          ) : (
            <label
              htmlFor="central-ticket-file"
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-input px-3 py-2 text-sm text-muted-foreground hover:bg-muted"
            >
              <ImagePlus aria-hidden="true" className="size-4 shrink-0" />
              Escolher imagem ou colar com Ctrl+V
            </label>
          )}
          {fileError ? (
            <p role="alert" className="text-xs text-destructive">
              {fileError}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">PNG, JPG, WEBP ou GIF até 10 MB.</p>
          )}
        </div>
      </div>
    </Dialog>
  );
}
