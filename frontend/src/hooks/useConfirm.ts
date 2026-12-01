// Confirmation dialog hook

import { useCallback } from 'react';
import { useConfirm as useConfirmContext } from './useAppContext';
import type { ConfirmDialogState } from '../context/types';

export interface UseConfirmReturn {
  showConfirm: (
    dialog: Omit<ConfirmDialogState, 'isOpen' | 'onConfirm' | 'onCancel'>
  ) => Promise<boolean>;
  hideConfirm: () => void;
  confirmDialog: ConfirmDialogState | null;
}

export function useConfirm(): UseConfirmReturn {
  const { showConfirm, hideConfirm, confirmDialog } = useConfirmContext();

  const showConfirmPromise = useCallback(
    (dialog: Omit<ConfirmDialogState, 'isOpen' | 'onConfirm' | 'onCancel'>): Promise<boolean> => {
      return new Promise((resolve) => {
        showConfirm({
          ...dialog,
          onConfirm: () => {
            hideConfirm();
            resolve(true);
          },
          onCancel: () => {
            hideConfirm();
            resolve(false);
          },
        });
      });
    },
    [showConfirm, hideConfirm]
  );

  return {
    showConfirm: showConfirmPromise,
    hideConfirm,
    confirmDialog,
  };
}
