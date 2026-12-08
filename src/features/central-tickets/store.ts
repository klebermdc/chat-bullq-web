import { create } from 'zustand';

/**
 * Abre o diálogo de fora do menu: no celular o menu é um drawer que fecha
 * ao clicar, então o diálogo fica montado no layout, não dentro do menu.
 */
interface CentralTicketDialogState {
  isOpen: boolean;
  open: () => void;
  close: () => void;
}

export const useCentralTicketDialog = create<CentralTicketDialogState>((set) => ({
  isOpen: false,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
}));
