// Application context with useReducer for global state management

import {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
  type Dispatch,
} from 'react';
import { appReducer, initialAppState } from '../reducers/appReducer';
import type {
  AppState,
  AppAction,
  Toast,
  ConfirmDialogState,
  KeyboardShortcut,
  SearchHistoryItem,
} from '../context/types';

// Context type
export interface AppContextType {
  state: AppState;
  dispatch: Dispatch<AppAction>;
  // Convenience methods
  showToast: (toast: Omit<Toast, 'id'>) => void;
  hideToast: (id: string) => void;
  showConfirm: (dialog: Omit<ConfirmDialogState, 'isOpen'>) => void;
  hideConfirm: () => void;
  registerShortcuts: (shortcuts: KeyboardShortcut[]) => () => void;
}

const AppContext = createContext<AppContextType | null>(null);

function initializeState(state: AppState): AppState {
  let savedTheme: string | null = null;
  let history = state.search.history;
  try {
    savedTheme = localStorage.getItem('theme');
  } catch {
    /* Storage may be unavailable. */
  }
  try {
    const savedHistory: unknown = JSON.parse(localStorage.getItem('searchHistory') || 'null');
    if (Array.isArray(savedHistory)) {
      history = savedHistory
        .filter(
          (item): item is SearchHistoryItem =>
            item &&
            typeof item.query === 'string' &&
            typeof item.timestamp === 'number' &&
            typeof item.resultCount === 'number'
        )
        .slice(0, state.search.maxHistorySize);
    }
  } catch {
    /* Ignore unavailable or invalid saved history. */
  }
  const theme =
    savedTheme === 'light' || savedTheme === 'dark'
      ? savedTheme
      : window.matchMedia('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark';
  return { ...state, search: { ...state.search, history }, ui: { ...state.ui, theme } };
}

// Generate unique IDs
let toastId = 0;
const generateToastId = () => `toast-${Date.now()}-${++toastId}`;

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, initialAppState, initializeState);

  // Persist theme to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('theme', state.ui.theme);
    } catch {
      /* Theme still works for this session. */
    }
    document.documentElement.setAttribute('data-theme', state.ui.theme);
  }, [state.ui.theme]);

  // Persist search history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('searchHistory', JSON.stringify(state.search.history));
    } catch {
      /* Storage may be unavailable. */
    }
  }, [state.search.history]);

  // Keyboard shortcuts handler
  const registerShortcuts = useCallback((shortcuts: KeyboardShortcut[]) => {
    const handler = (event: KeyboardEvent) => {
      for (const shortcut of shortcuts) {
        const ctrlMatch = shortcut.ctrlKey ? event.ctrlKey : !event.ctrlKey;
        const metaMatch = shortcut.metaKey ? event.metaKey : !event.metaKey;
        const shiftMatch = shortcut.shiftKey ? event.shiftKey : !event.shiftKey;
        const altMatch = shortcut.altKey ? event.altKey : !event.altKey;

        if (
          event.key.toLowerCase() === shortcut.key.toLowerCase() &&
          ctrlMatch &&
          metaMatch &&
          shiftMatch &&
          altMatch
        ) {
          // Don't trigger if typing in an input/textarea
          const target = event.target as HTMLElement;
          if (
            target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable
          ) {
            return;
          }
          event.preventDefault();
          shortcut.action();
          break;
        }
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Toast methods
  const showToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = generateToastId();
    dispatch({ type: 'UI_ADD_TOAST', payload: { ...toast, id } });

    // Auto-dismiss
    const duration = toast.duration ?? 5000;
    if (duration > 0) {
      setTimeout(() => {
        dispatch({ type: 'UI_REMOVE_TOAST', payload: id });
      }, duration);
    }
  }, []);

  const hideToast = useCallback((id: string) => {
    dispatch({ type: 'UI_REMOVE_TOAST', payload: id });
  }, []);

  // Confirm dialog methods
  const showConfirm = useCallback((dialog: Omit<ConfirmDialogState, 'isOpen'>) => {
    dispatch({
      type: 'UI_SET_CONFIRM_DIALOG',
      payload: { ...dialog, isOpen: true },
    });
  }, []);

  const hideConfirm = useCallback(() => {
    dispatch({ type: 'UI_SET_CONFIRM_DIALOG', payload: null });
  }, []);

  const value = useMemo(
    () => ({
      state,
      dispatch,
      showToast,
      hideToast,
      showConfirm,
      hideConfirm,
      registerShortcuts,
    }),
    [state, showToast, hideToast, showConfirm, hideConfirm, registerShortcuts]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// Hooks for consuming context
export function useAppContext(): AppContextType {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
}

// Selector hooks for specific state slices (prevent unnecessary re-renders)
export function useVideosState() {
  const { state } = useAppContext();
  return state.videos;
}

export function useTranscriptionState() {
  const { state } = useAppContext();
  return state.transcription;
}

export function useTranscriptState() {
  const { state } = useAppContext();
  return state.transcript;
}

export function useSearchState() {
  const { state } = useAppContext();
  return state.search;
}

export function useSettingsState() {
  const { state } = useAppContext();
  return state.settings;
}

export function useUIState() {
  const { state, dispatch } = useAppContext();
  const navigate = (page: typeof state.ui.page) => {
    dispatch({ type: 'UI_SET_PAGE', payload: page });
  };
  return {
    ...state.ui,
    navigate,
  };
}

export function useDispatch() {
  const { dispatch } = useAppContext();
  return dispatch;
}

export function useToast() {
  const { showToast, hideToast } = useAppContext();
  return { showToast, hideToast };
}

export function useConfirm() {
  const { showConfirm, hideConfirm, state } = useAppContext();
  return { showConfirm, hideConfirm, confirmDialog: state.ui.confirmDialog };
}
