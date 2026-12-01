// Application state types for global state management

export type Page = 'dashboard' | 'new' | 'library' | 'search' | 'settings' | 'transcript';

export type VideoStatus =
  | 'pending'
  | 'downloading'
  | 'processing'
  | 'transcribing'
  | 'indexing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface Video {
  id: string;
  youtube_id: string;
  title: string;
  channel?: string | null;
  thumbnail_url?: string | null;
  duration_seconds?: number | null;
  language?: string | null;
  status: VideoStatus | string;
  model_used?: string;
  created_at?: string;
  completed_at?: string | null;
  segment_count: number;
}

export interface Segment {
  id: string;
  segment_index: number;
  start_seconds: number;
  end_seconds: number;
  text: string;
  edited_text?: string | null;
  confidence?: number | null;
  draft: string;
}

export interface Job {
  id: string;
  video_id: string;
  status: VideoStatus | string;
  progress: number;
  current_step?: string | null;
  error_message?: string | null;
  retry_count?: number;
}

export interface SearchResult {
  segment_id: string;
  video_id: string;
  video_title: string;
  text: string;
  start_seconds: number;
  end_seconds: number;
  score: number;
  youtube_url: string;
  thumbnail?: string | null;
}

export interface AppSettings {
  model: string;
  device: string;
  download_dir: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  model: 'base',
  device: 'auto',
  download_dir: '',
};

export interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  duration?: number;
}

export interface ConfirmDialogState {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  variant?: 'danger' | 'primary';
}

export interface SearchHistoryItem {
  query: string;
  timestamp: number;
  resultCount: number;
}

export interface KeyboardShortcut {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  action: () => void;
  description: string;
}

// State slices for better organization
export interface VideosState {
  videos: Video[];
  selectedVideo: Video | null;
  filter: 'all' | VideoStatus | string;
  loading: boolean;
  error: string | null;
}

export interface TranscriptionState {
  job: Job | null;
  pollTimer: number | null;
  loading: boolean;
  error: string | null;
}

export interface TranscriptState {
  segments: Segment[];
  selectedVideo: Video | null;
  loading: boolean;
  error: string | null;
  savingSegmentId: string | null;
  // Autosave state
  autosaveStatus: 'idle' | 'saving' | 'saved' | 'failed' | 'retrying';
  autosaveError: string | null;
  autosaveRetryCount: number;
  maxAutosaveRetries: number;
  // Version tracking for overwrite protection
  segmentVersions: Record<string, number>;
  undoStack: Segment[][];
  redoStack: Segment[][];
  maxUndoSize: number;
}

export interface SearchState {
  query: string;
  results: SearchResult[];
  loading: boolean;
  error: string | null;
  history: SearchHistoryItem[];
  currentSearchController: AbortController | null;
  // Pagination
  currentPage: number;
  pageSize: number;
  hasMore: boolean;
  // History config
  maxHistorySize: number;
}

export interface SettingsState {
  settings: AppSettings;
  loading: boolean;
  error: string | null;
}

export interface UIState {
  page: Page;
  toasts: Toast[];
  confirmDialog: ConfirmDialogState | null;
  theme: 'light' | 'dark';
  sidebarOpen: boolean;
  apiOnline: boolean;
}

export interface AppState {
  videos: VideosState;
  transcription: TranscriptionState;
  transcript: TranscriptState;
  search: SearchState;
  settings: SettingsState;
  ui: UIState;
}

export type AppDispatch = React.Dispatch<AppAction>;

// Action types
export type AppAction =
  // Videos actions
  | { type: 'VIDEOS_SET'; payload: Video[] }
  | { type: 'VIDEOS_ADD'; payload: Video }
  | { type: 'VIDEOS_UPDATE'; payload: { id: string; updates: Partial<Video> } }
  | { type: 'VIDEOS_REMOVE'; payload: string }
  | { type: 'VIDEOS_SET_SELECTED'; payload: Video | null }
  | { type: 'VIDEOS_SET_FILTER'; payload: VideosState['filter'] }
  | { type: 'VIDEOS_SET_LOADING'; payload: boolean }
  | { type: 'VIDEOS_SET_ERROR'; payload: string | null }

  // Transcription actions
  | { type: 'TRANSCRIPTION_SET_JOB'; payload: Job | null }
  | { type: 'TRANSCRIPTION_UPDATE_JOB'; payload: Partial<Job> }
  | { type: 'TRANSCRIPTION_SET_LOADING'; payload: boolean }
  | { type: 'TRANSCRIPTION_SET_ERROR'; payload: string | null }
  | { type: 'TRANSCRIPTION_SET_POLL_TIMER'; payload: number | null }

  // Transcript actions
  | { type: 'TRANSCRIPT_SET_SEGMENTS'; payload: Segment[] }
  | { type: 'TRANSCRIPT_UPDATE_SEGMENT'; payload: { id: string; draft: string } }
  | { type: 'TRANSCRIPT_SAVE_SEGMENT_START'; payload: string }
  | { type: 'TRANSCRIPT_SAVE_SEGMENT_SUCCESS'; payload: { id: string; text: string } }
  | { type: 'TRANSCRIPT_SAVE_SEGMENT_ERROR'; payload: string }
  | { type: 'TRANSCRIPT_SET_SELECTED_VIDEO'; payload: Video | null }
  | { type: 'TRANSCRIPT_SET_LOADING'; payload: boolean }
  | { type: 'TRANSCRIPT_SET_ERROR'; payload: string | null }
  // Autosave actions
  | { type: 'TRANSCRIPT_AUTOSAVE_START'; payload: string }
  | { type: 'TRANSCRIPT_AUTOSAVE_SUCCESS'; payload: { id: string; version: number } }
  | { type: 'TRANSCRIPT_AUTOSAVE_ERROR'; payload: { id: string; error: string } }
  | { type: 'TRANSCRIPT_AUTOSAVE_CONFLICT'; payload: { id: string; error: string } }
  | { type: 'TRANSCRIPT_AUTOSAVE_RETRY'; payload: string }
  | { type: 'TRANSCRIPT_SET_SEGMENT_VERSION'; payload: { id: string; version: number } }
  | { type: 'TRANSCRIPT_PUSH_UNDO'; payload: Segment[] }
  | { type: 'TRANSCRIPT_UNDO' }
  | { type: 'TRANSCRIPT_REDO' }
  | { type: 'TRANSCRIPT_CLEAR_HISTORY' }

  // Search actions
  | { type: 'SEARCH_SET_QUERY'; payload: string }
  | { type: 'SEARCH_SET_RESULTS'; payload: SearchResult[] }
  | { type: 'SEARCH_SET_LOADING'; payload: boolean }
  | { type: 'SEARCH_SET_ERROR'; payload: string | null }
  | { type: 'SEARCH_ADD_HISTORY'; payload: SearchHistoryItem }
  | { type: 'SEARCH_SET_HISTORY'; payload: SearchHistoryItem[] }
  | { type: 'SEARCH_CLEAR_HISTORY' }
  | { type: 'SEARCH_SET_CONTROLLER'; payload: AbortController | null }
  | { type: 'SEARCH_REMOVE_HISTORY_ITEM'; payload: string }
  | { type: 'SEARCH_SET_PAGE'; payload: number }
  | { type: 'SEARCH_SET_HAS_MORE'; payload: boolean }
  | { type: 'SEARCH_RESET_PAGINATION' }

  // Settings actions
  | { type: 'SETTINGS_SET'; payload: AppSettings }
  | { type: 'SETTINGS_SET_LOADING'; payload: boolean }
  | { type: 'SETTINGS_SET_ERROR'; payload: string | null }

  // UI actions
  | { type: 'UI_SET_PAGE'; payload: Page }
  | { type: 'UI_ADD_TOAST'; payload: Toast }
  | { type: 'UI_REMOVE_TOAST'; payload: string }
  | { type: 'UI_SET_CONFIRM_DIALOG'; payload: ConfirmDialogState | null }
  | { type: 'UI_SET_THEME'; payload: 'light' | 'dark' }
  | { type: 'UI_SET_SIDEBAR_OPEN'; payload: boolean }
  | { type: 'UI_SET_API_ONLINE'; payload: boolean }
  | { type: 'UI_CLEAR_MESSAGES' };

// Initial state
export const initialAppState: AppState = {
  videos: {
    videos: [],
    selectedVideo: null,
    filter: 'all',
    loading: false,
    error: null,
  },
  transcription: {
    job: null,
    pollTimer: null,
    loading: false,
    error: null,
  },
  transcript: {
    segments: [],
    selectedVideo: null,
    loading: false,
    error: null,
    savingSegmentId: null,
    // Autosave state
    autosaveStatus: 'idle',
    autosaveError: null,
    autosaveRetryCount: 0,
    maxAutosaveRetries: 3,
    // Version tracking for overwrite protection
    segmentVersions: {},
    undoStack: [],
    redoStack: [],
    maxUndoSize: 50,
  },
  search: {
    query: '',
    results: [],
    loading: false,
    error: null,
    history: [],
    currentSearchController: null,
    // Pagination
    currentPage: 0,
    pageSize: 20,
    hasMore: false,
    // History config
    maxHistorySize: 50,
  },
  settings: {
    settings: DEFAULT_SETTINGS,
    loading: false,
    error: null,
  },
  ui: {
    page: 'dashboard',
    toasts: [],
    confirmDialog: null,
    theme: 'dark',
    sidebarOpen: true,
    apiOnline: false,
  },
};
