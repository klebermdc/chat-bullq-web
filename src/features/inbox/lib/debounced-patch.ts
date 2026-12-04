/**
 * Junta patches de preferência e grava uma vez só depois de `delayMs`.
 * `flush()` grava na hora o que estiver pendente — usado quando o componente
 * desmonta (ex.: o menu de clique direito fecha logo após "Fixar conversa").
 * Sem isso o timer era cancelado e a mudança nunca chegava ao servidor.
 */
export function createDebouncedPatch<T extends object>(
  write: (pending: T) => void,
  delayMs: number,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: T | null = null;

  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    if (!pending) return;
    const toWrite = pending;
    pending = null;
    write(toWrite);
  };

  const schedule = (patch: T) => {
    pending = { ...(pending ?? ({} as T)), ...patch };
    clearTimeout(timer);
    timer = setTimeout(flush, delayMs);
  };

  return { schedule, flush };
}
