// Undo/Redo hook

import { useCallback, useRef, useState } from 'react';

export interface UseUndoRedoOptions<T> {
  /** Maximum number of history states to keep */
  maxHistorySize?: number;
  /** Function to compare states for equality */
  equals?: (a: T, b: T) => boolean;
}

export interface UseUndoRedoReturn<T> {
  /** Current state */
  state: T;
  /** Set state and push to history */
  setState: (newState: T | ((prev: T) => T)) => void;
  /** Undo last change */
  undo: () => void;
  /** Redo last undone change */
  redo: () => void;
  /** Clear history */
  clearHistory: () => void;
  /** Whether undo is available */
  canUndo: boolean;
  /** Whether redo is available */
  canRedo: boolean;
  /** Reset to initial state */
  reset: (initialState: T) => void;
}

export function useUndoRedo<T>(
  initialState: T,
  options: UseUndoRedoOptions<T> = {}
): UseUndoRedoReturn<T> {
  const { maxHistorySize = 50, equals = (a, b) => a === b } = options;

  const [state, setStateInternal] = useState<T>(initialState);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const pastRef = useRef<T[]>([]);
  const futureRef = useRef<T[]>([]);

  const updateCanUndoRedo = useCallback(() => {
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  }, []);

  const setState = useCallback(
    (newState: T | ((prev: T) => T)) => {
      setStateInternal((prev) => {
        const nextState =
          typeof newState === 'function' ? (newState as (prev: T) => T)(prev) : newState;

        // Don't push to history if state hasn't changed
        if (equals(prev, nextState)) {
          return prev;
        }

        // Push current state to past
        pastRef.current = [...pastRef.current.slice(-maxHistorySize + 1), prev];
        // Clear future on new action
        futureRef.current = [];
        updateCanUndoRedo();

        return nextState;
      });
    },
    [equals, maxHistorySize, updateCanUndoRedo]
  );

  const undo = useCallback(() => {
    setStateInternal((prev) => {
      if (pastRef.current.length === 0) return prev;

      const previousState = pastRef.current[pastRef.current.length - 1];
      pastRef.current = pastRef.current.slice(0, -1);
      futureRef.current = [prev, ...futureRef.current];
      updateCanUndoRedo();

      return previousState;
    });
  }, [updateCanUndoRedo]);

  const redo = useCallback(() => {
    setStateInternal((prev) => {
      if (futureRef.current.length === 0) return prev;

      const nextState = futureRef.current[0];
      futureRef.current = futureRef.current.slice(1);
      pastRef.current = [...pastRef.current, prev];
      updateCanUndoRedo();

      return nextState;
    });
  }, [updateCanUndoRedo]);

  const clearHistory = useCallback(() => {
    pastRef.current = [];
    futureRef.current = [];
    updateCanUndoRedo();
  }, [updateCanUndoRedo]);

  const reset = useCallback(
    (newInitialState: T) => {
      setStateInternal(newInitialState);
      pastRef.current = [];
      futureRef.current = [];
      updateCanUndoRedo();
    },
    [updateCanUndoRedo]
  );

  return {
    state,
    setState,
    undo,
    redo,
    clearHistory,
    canUndo,
    canRedo,
    reset,
  };
}

// Hook for managing undo/redo on a specific array of items
export interface UseArrayUndoRedoOptions<T> {
  maxHistorySize?: number;
  equals?: (a: T, b: T) => boolean;
}

export interface UseArrayUndoRedoReturn<T> {
  items: T[];
  setItems: (items: T[] | ((prev: T[]) => T[])) => void;
  updateItem: (id: string | number, updates: Partial<T>) => void;
  addItem: (item: T) => void;
  removeItem: (id: string | number) => void;
  undo: () => void;
  redo: () => void;
  clearHistory: () => void;
  canUndo: boolean;
  canRedo: boolean;
  reset: (initialItems: T[]) => void;
}

export function useArrayUndoRedo<T extends { id: string | number }>(
  initialItems: T[],
  options: UseArrayUndoRedoOptions<T> = {}
): UseArrayUndoRedoReturn<T> {
  const { maxHistorySize = 50, equals = (a, b) => a.id === b.id } = options;

  const [items, setItemsInternal] = useState<T[]>(initialItems);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const pastRef = useRef<T[][]>([]);
  const futureRef = useRef<T[][]>([]);

  const updateCanUndoRedo = useCallback(() => {
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  }, []);

  const pushToHistory = useCallback(
    (currentItems: T[]) => {
      pastRef.current = [...pastRef.current.slice(-maxHistorySize + 1), currentItems];
      futureRef.current = [];
      updateCanUndoRedo();
    },
    [maxHistorySize, updateCanUndoRedo]
  );

  const setItems = useCallback(
    (newItems: T[] | ((prev: T[]) => T[])) => {
      setItemsInternal((prev) => {
        const nextItems = typeof newItems === 'function' ? newItems(prev) : newItems;

        // Check if items actually changed
        if (
          prev.length === nextItems.length &&
          prev.every((item, index) => equals(item, nextItems[index]))
        ) {
          return prev;
        }

        pushToHistory(prev);
        return nextItems;
      });
    },
    [equals, pushToHistory]
  );

  const updateItem = useCallback(
    (id: string | number, updates: Partial<T>) => {
      setItemsInternal((prev) => {
        const index = prev.findIndex((item) => equals(item, { id } as T));
        if (index === -1) return prev;

        const nextItems = [...prev];
        nextItems[index] = { ...nextItems[index], ...updates };
        pushToHistory(prev);
        return nextItems;
      });
    },
    [equals, pushToHistory]
  );

  const addItem = useCallback(
    (item: T) => {
      setItemsInternal((prev) => {
        const nextItems = [...prev, item];
        pushToHistory(prev);
        return nextItems;
      });
    },
    [pushToHistory]
  );

  const removeItem = useCallback(
    (id: string | number) => {
      setItemsInternal((prev) => {
        const nextItems = prev.filter((item) => !equals(item, { id } as T));
        if (nextItems.length === prev.length) return prev;
        pushToHistory(prev);
        return nextItems;
      });
    },
    [equals, pushToHistory]
  );

  const undo = useCallback(() => {
    setItemsInternal((prev) => {
      if (pastRef.current.length === 0) return prev;

      const previousItems = pastRef.current[pastRef.current.length - 1];
      pastRef.current = pastRef.current.slice(0, -1);
      futureRef.current = [prev, ...futureRef.current];
      updateCanUndoRedo();

      return previousItems;
    });
  }, [updateCanUndoRedo]);

  const redo = useCallback(() => {
    setItemsInternal((prev) => {
      if (futureRef.current.length === 0) return prev;

      const nextItems = futureRef.current[0];
      futureRef.current = futureRef.current.slice(1);
      pastRef.current = [...pastRef.current, prev];
      updateCanUndoRedo();

      return nextItems;
    });
  }, [updateCanUndoRedo]);

  const clearHistory = useCallback(() => {
    pastRef.current = [];
    futureRef.current = [];
    updateCanUndoRedo();
  }, [updateCanUndoRedo]);

  const reset = useCallback(
    (newInitialItems: T[]) => {
      setItemsInternal(newInitialItems);
      pastRef.current = [];
      futureRef.current = [];
      updateCanUndoRedo();
    },
    [updateCanUndoRedo]
  );

  return {
    items,
    setItems,
    updateItem,
    addItem,
    removeItem,
    undo,
    redo,
    clearHistory,
    canUndo,
    canRedo,
    reset,
  };
}
