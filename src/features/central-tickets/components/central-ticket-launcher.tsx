'use client';

import { usePathname } from 'next/navigation';
import { useCentralTicketDialog } from '../store';
import { OpenCentralTicketDialog } from './open-central-ticket-dialog';

/** Montado no layout do dashboard; o menu só chama `open()`. */
export function CentralTicketLauncher() {
  const pathname = usePathname();
  const isOpen = useCentralTicketDialog((s) => s.isOpen);
  const close = useCentralTicketDialog((s) => s.close);
  return <OpenCentralTicketDialog open={isOpen} onClose={close} pagina={pathname ?? undefined} />;
}
