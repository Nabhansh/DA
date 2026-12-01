// Re-export context hooks for easier imports

export {
  useAppContext,
  useVideosState,
  useTranscriptionState,
  useTranscriptState,
  useSearchState,
  useSettingsState,
  useUIState,
  useDispatch,
  useToast,
  useConfirm,
  AppProvider,
} from '../context/AppContext';

export type { AppContextType } from '../context/AppContext';
export type {
  AppState,
  AppAction,
  Video,
  Segment,
  Job,
  SearchResult,
  AppSettings,
  Toast,
  ConfirmDialogState,
  SearchHistoryItem,
  KeyboardShortcut,
  Page,
  VideoStatus,
} from '../context/types';
