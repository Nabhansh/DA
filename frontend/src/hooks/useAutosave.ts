// Autosave hook with debouncing and retry logic

import { useCallback, useEffect, useRef, useState } from 'react';

export interface AutosaveOptions<T> {
  /** The data to autosave */
  data: T;
  /** Function to save the data */
  onSave: (data: T) => Promise<void>;
  /** Debounce delay in ms */
  debounceMs?: number;
  /** Maximum retry attempts */
  maxRetries?: number;
  /** Delay between retries in ms */
  retryDelayMs?: number;
  /** Callback when save starts */
  onSaveStart?: () => void;
  /** Callback when save succeeds */
  onSaveSuccess?: () => void;
  /** Callback when save fails after all retries */
  onSaveError?: (error: Error) => void;
  /** Whether autosave is enabled */
  enabled?: boolean;
}

export interface AutosaveState {
  status: 'idle' | 'saving' | 'saved' | 'error';
  lastSaved: Date | null;
  error: Error | null;
  pendingChanges: boolean;
}

export interface UseAutosaveReturn {
  state: AutosaveState;
  saveNow: () => Promise<void>;
  enable: () => void;
  disable: () => void;
}

export function useAutosave<T extends object>({
  data,
  onSave,
  debounceMs = 1000,
  maxRetries = 3,
  retryDelayMs = 1000,
  onSaveStart,
  onSaveSuccess,
  onSaveError,
  enabled = true,
}: AutosaveOptions<T>): UseAutosaveReturn {
  // Ensure type parameter is used
  void data;
  const [state, setState] = useState<AutosaveState>({
    status: 'idle',
    lastSaved: null,
    error: null,
    pendingChanges: false,
  });

  const timeoutRef = useRef<number | null>(null);
  const dataRef = useRef(data);
  const savePromiseRef = useRef<Promise<void> | null>(null);
  const isMountedRef = useRef(true);
  const retryCountRef = useRef(0);

  // Keep dataRef updated
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  // Track pending changes
  useEffect(() => {
    if (enabled) {
      // Use a timeout to avoid synchronous setState in effect
      const timer = setTimeout(() => {
        setState((prev) => ({ ...prev, pendingChanges: true }));
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [data, enabled]);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const performSave = useCallback(async (): Promise<void> => {
    if (!enabled || !isMountedRef.current) return;

    const currentData = dataRef.current;
    if (!currentData) return;

    // If there's already a save in progress, wait for it
    if (savePromiseRef.current) {
      try {
        await savePromiseRef.current;
      } catch {
        // Ignore - we'll retry below
      }
    }

    setState((prev) => ({ ...prev, status: 'saving', error: null }));
    onSaveStart?.();

    const attemptSave = async (attempt: number): Promise<void> => {
      try {
        await onSave(currentData);
        if (!isMountedRef.current) return;

        setState((prev) => ({
          ...prev,
          status: 'saved',
          lastSaved: new Date(),
          pendingChanges: false,
          error: null,
        }));
        onSaveSuccess?.();
        retryCountRef.current = 0;
      } catch (error) {
        if (!isMountedRef.current) return;

        const err = error instanceof Error ? error : new Error(String(error));

        if (attempt < maxRetries) {
          retryCountRef.current = attempt + 1;
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt));
          return attemptSave(attempt + 1);
        }

        setState((prev) => ({
          ...prev,
          status: 'error',
          error: err,
        }));
        onSaveError?.(err);
        retryCountRef.current = 0;
      }
    };

    savePromiseRef.current = attemptSave(1);
    await savePromiseRef.current;
    savePromiseRef.current = null;
  }, [enabled, maxRetries, onSave, onSaveStart, onSaveSuccess, onSaveError, retryDelayMs]);

  // Debounced autosave
  useEffect(() => {
    if (!enabled) return;

    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = window.setTimeout(() => {
      performSave();
    }, debounceMs);

    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, [data, enabled, debounceMs, performSave]);

  const saveNow = useCallback(async () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    await performSave();
  }, [performSave]);

  const enable = useCallback(() => {
    // This is handled by the enabled prop
  }, []);

  const disable = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  return {
    state,
    saveNow,
    enable,
    disable,
  };
}
