// Toast notification hook

import { useCallback } from 'react';
import { useToast as useToastContext } from './useAppContext';
import type { Toast } from '../context/types';

export interface UseToastReturn {
  showToast: (toast: Omit<Toast, 'id'>) => void;
  hideToast: (id: string) => void;
  success: (message: string, duration?: number) => void;
  error: (message: string, duration?: number) => void;
  info: (message: string, duration?: number) => void;
  warning: (message: string, duration?: number) => void;
}

export function useToast(): UseToastReturn {
  const { showToast, hideToast } = useToastContext();

  const success = useCallback(
    (message: string, duration?: number) => {
      showToast({ type: 'success', message, duration });
    },
    [showToast]
  );

  const error = useCallback(
    (message: string, duration?: number) => {
      showToast({ type: 'error', message, duration });
    },
    [showToast]
  );

  const info = useCallback(
    (message: string, duration?: number) => {
      showToast({ type: 'info', message, duration });
    },
    [showToast]
  );

  const warning = useCallback(
    (message: string, duration?: number) => showToast({ type: 'warning', message, duration }),
    [showToast]
  );

  return {
    showToast,
    hideToast,
    success,
    error,
    info,
    warning,
  };
}
