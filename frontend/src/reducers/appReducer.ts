// Application state reducer

import type { AppState, AppAction } from '../context/types';
import { initialAppState } from '../context/types';

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    // Videos actions
    case 'VIDEOS_SET':
      return {
        ...state,
        videos: {
          ...state.videos,
          videos: action.payload,
          loading: false,
          error: null,
        },
      };

    case 'VIDEOS_ADD':
      return {
        ...state,
        videos: {
          ...state.videos,
          videos: [action.payload, ...state.videos.videos],
        },
      };

    case 'VIDEOS_UPDATE':
      return {
        ...state,
        videos: {
          ...state.videos,
          videos: state.videos.videos.map((video) =>
            video.id === action.payload.id ? { ...video, ...action.payload.updates } : video
          ),
          selectedVideo:
            state.videos.selectedVideo?.id === action.payload.id
              ? { ...state.videos.selectedVideo, ...action.payload.updates }
              : state.videos.selectedVideo,
        },
      };

    case 'VIDEOS_REMOVE':
      return {
        ...state,
        videos: {
          ...state.videos,
          videos: state.videos.videos.filter((video) => video.id !== action.payload),
          selectedVideo:
            state.videos.selectedVideo?.id === action.payload ? null : state.videos.selectedVideo,
        },
      };

    case 'VIDEOS_SET_SELECTED':
      return {
        ...state,
        videos: {
          ...state.videos,
          selectedVideo: action.payload,
        },
      };

    case 'VIDEOS_SET_FILTER':
      return {
        ...state,
        videos: {
          ...state.videos,
          filter: action.payload,
        },
      };

    case 'VIDEOS_SET_LOADING':
      return {
        ...state,
        videos: {
          ...state.videos,
          loading: action.payload,
        },
      };

    case 'VIDEOS_SET_ERROR':
      return {
        ...state,
        videos: {
          ...state.videos,
          loading: false,
          error: action.payload,
        },
      };

    // Transcription actions
    case 'TRANSCRIPTION_SET_JOB':
      return {
        ...state,
        transcription: {
          ...state.transcription,
          job: action.payload,
          loading: false,
        },
      };

    case 'TRANSCRIPTION_UPDATE_JOB':
      return {
        ...state,
        transcription: {
          ...state.transcription,
          job: state.transcription.job ? { ...state.transcription.job, ...action.payload } : null,
        },
      };

    case 'TRANSCRIPTION_SET_LOADING':
      return {
        ...state,
        transcription: {
          ...state.transcription,
          loading: action.payload,
        },
      };

    case 'TRANSCRIPTION_SET_ERROR':
      return {
        ...state,
        transcription: {
          ...state.transcription,
          loading: false,
          error: action.payload,
        },
      };

    case 'TRANSCRIPTION_SET_POLL_TIMER':
      return {
        ...state,
        transcription: {
          ...state.transcription,
          pollTimer: action.payload,
        },
      };

    // Transcript actions
    case 'TRANSCRIPT_SET_SEGMENTS':
      return {
        ...state,
        transcript: {
          ...state.transcript,
          segments: action.payload,
          loading: false,
          error: null,
          undoStack: [],
          redoStack: [],
        },
      };

    case 'TRANSCRIPT_UPDATE_SEGMENT': {
      const updatedSegments = state.transcript.segments.map((segment) =>
        segment.id === action.payload.id ? { ...segment, draft: action.payload.draft } : segment
      );
      return {
        ...state,
        transcript: {
          ...state.transcript,
          segments: updatedSegments,
        },
      };
    }

    case 'TRANSCRIPT_SAVE_SEGMENT_START':
      return {
        ...state,
        transcript: {
          ...state.transcript,
          savingSegmentId: action.payload,
        },
      };

    case 'TRANSCRIPT_SAVE_SEGMENT_SUCCESS': {
      const updatedSegments = state.transcript.segments.map((segment) =>
        segment.id === action.payload.id
          ? {
              ...segment,
              text: action.payload.text,
              edited_text: action.payload.text,
              draft: segment.draft === action.payload.text ? action.payload.text : segment.draft,
            }
          : segment
      );
      return {
        ...state,
        transcript: {
          ...state.transcript,
          segments: updatedSegments,
          savingSegmentId: null,
        },
      };
    }

    case 'TRANSCRIPT_SAVE_SEGMENT_ERROR':
      return {
        ...state,
        transcript: {
          ...state.transcript,
          savingSegmentId: null,
          error: action.payload,
        },
      };

    // Autosave actions
    case 'TRANSCRIPT_AUTOSAVE_START':
      return {
        ...state,
        transcript: {
          ...state.transcript,
          autosaveStatus: 'saving',
          autosaveError: null,
        },
      };

    case 'TRANSCRIPT_AUTOSAVE_SUCCESS': {
      const { id, version } = action.payload;
      const updatedVersions = { ...state.transcript.segmentVersions, [id]: version };
      return {
        ...state,
        transcript: {
          ...state.transcript,
          autosaveStatus: 'saved',
          autosaveError: null,
          autosaveRetryCount: 0,
          segmentVersions: updatedVersions,
        },
      };
    }

    case 'TRANSCRIPT_AUTOSAVE_ERROR': {
      const { error } = action.payload;
      const retryCount = state.transcript.autosaveRetryCount + 1;
      const willRetry = retryCount <= state.transcript.maxAutosaveRetries;
      return {
        ...state,
        transcript: {
          ...state.transcript,
          autosaveStatus: willRetry ? 'retrying' : 'failed',
          autosaveError: error,
          autosaveRetryCount: retryCount,
        },
      };
    }

    case 'TRANSCRIPT_AUTOSAVE_CONFLICT':
      return {
        ...state,
        transcript: {
          ...state.transcript,
          autosaveStatus: 'failed',
          autosaveError: action.payload.error,
        },
      };

    case 'TRANSCRIPT_AUTOSAVE_RETRY':
      return {
        ...state,
        transcript: {
          ...state.transcript,
          autosaveStatus: 'saving',
        },
      };

    case 'TRANSCRIPT_SET_SEGMENT_VERSION': {
      const { id, version } = action.payload;
      const updatedVersions = { ...state.transcript.segmentVersions, [id]: version };
      return {
        ...state,
        transcript: {
          ...state.transcript,
          segmentVersions: updatedVersions,
        },
      };
    }

    case 'TRANSCRIPT_SET_SELECTED_VIDEO':
      return {
        ...state,
        transcript: {
          ...state.transcript,
          selectedVideo: action.payload,
          segments: [],
          loading: true,
          error: null,
          undoStack: [],
          redoStack: [],
        },
      };

    case 'TRANSCRIPT_SET_LOADING':
      return {
        ...state,
        transcript: {
          ...state.transcript,
          loading: action.payload,
        },
      };

    case 'TRANSCRIPT_SET_ERROR':
      return {
        ...state,
        transcript: {
          ...state.transcript,
          loading: false,
          error: action.payload,
        },
      };

    case 'TRANSCRIPT_PUSH_UNDO':
      return {
        ...state,
        transcript: {
          ...state.transcript,
          undoStack: [
            ...state.transcript.undoStack.slice(-state.transcript.maxUndoSize + 1),
            action.payload,
          ],
          redoStack: [],
        },
      };

    case 'TRANSCRIPT_UNDO': {
      if (state.transcript.undoStack.length === 0) return state;
      const previousSegments = state.transcript.undoStack[state.transcript.undoStack.length - 1];
      const persistedSegments = new Map(
        state.transcript.segments.map((segment) => [segment.id, segment])
      );
      return {
        ...state,
        transcript: {
          ...state.transcript,
          segments: previousSegments.map((segment) => {
            const persisted = persistedSegments.get(segment.id);
            return persisted
              ? { ...segment, text: persisted.text, edited_text: persisted.edited_text }
              : segment;
          }),
          undoStack: state.transcript.undoStack.slice(0, -1),
          redoStack: [...state.transcript.redoStack, state.transcript.segments],
        },
      };
    }

    case 'TRANSCRIPT_REDO': {
      if (state.transcript.redoStack.length === 0) return state;
      const nextSegments = state.transcript.redoStack[state.transcript.redoStack.length - 1];
      const persistedSegments = new Map(
        state.transcript.segments.map((segment) => [segment.id, segment])
      );
      return {
        ...state,
        transcript: {
          ...state.transcript,
          segments: nextSegments.map((segment) => {
            const persisted = persistedSegments.get(segment.id);
            return persisted
              ? { ...segment, text: persisted.text, edited_text: persisted.edited_text }
              : segment;
          }),
          undoStack: [...state.transcript.undoStack, state.transcript.segments],
          redoStack: state.transcript.redoStack.slice(0, -1),
        },
      };
    }

    case 'TRANSCRIPT_CLEAR_HISTORY':
      return {
        ...state,
        transcript: {
          ...state.transcript,
          undoStack: [],
          redoStack: [],
        },
      };

    // Search actions
    case 'SEARCH_SET_QUERY':
      return {
        ...state,
        search: {
          ...state.search,
          query: action.payload,
        },
      };

    case 'SEARCH_SET_RESULTS':
      return {
        ...state,
        search: {
          ...state.search,
          results: action.payload,
          loading: false,
        },
      };

    case 'SEARCH_SET_LOADING':
      return {
        ...state,
        search: {
          ...state.search,
          loading: action.payload,
        },
      };

    case 'SEARCH_SET_ERROR':
      return {
        ...state,
        search: {
          ...state.search,
          loading: false,
          error: action.payload,
        },
      };

    case 'SEARCH_ADD_HISTORY':
      return {
        ...state,
        search: {
          ...state.search,
          history:
            state.search.history[0]?.query.trim().toLowerCase() ===
            action.payload.query.trim().toLowerCase()
              ? state.search.history
              : [action.payload, ...state.search.history].slice(0, state.search.maxHistorySize),
        },
      };

    case 'SEARCH_SET_HISTORY':
      return {
        ...state,
        search: { ...state.search, history: action.payload.slice(0, state.search.maxHistorySize) },
      };

    case 'SEARCH_CLEAR_HISTORY':
      return {
        ...state,
        search: {
          ...state.search,
          history: [],
        },
      };

    case 'SEARCH_SET_CONTROLLER':
      return {
        ...state,
        search: {
          ...state.search,
          currentSearchController: action.payload,
        },
      };

    case 'SEARCH_REMOVE_HISTORY_ITEM':
      return {
        ...state,
        search: {
          ...state.search,
          history: state.search.history.filter((item) => item.query !== action.payload),
        },
      };

    case 'SEARCH_SET_PAGE':
      return {
        ...state,
        search: {
          ...state.search,
          currentPage: action.payload,
        },
      };

    case 'SEARCH_SET_HAS_MORE':
      return {
        ...state,
        search: {
          ...state.search,
          hasMore: action.payload,
        },
      };

    case 'SEARCH_RESET_PAGINATION':
      return {
        ...state,
        search: {
          ...state.search,
          currentPage: 0,
          hasMore: false,
        },
      };

    // Settings actions
    case 'SETTINGS_SET':
      return {
        ...state,
        settings: {
          ...state.settings,
          settings: action.payload,
          loading: false,
        },
      };

    case 'SETTINGS_SET_LOADING':
      return {
        ...state,
        settings: {
          ...state.settings,
          loading: action.payload,
        },
      };

    case 'SETTINGS_SET_ERROR':
      return {
        ...state,
        settings: {
          ...state.settings,
          loading: false,
          error: action.payload,
        },
      };

    // UI actions
    case 'UI_SET_PAGE':
      return {
        ...state,
        ui: {
          ...state.ui,
          page: action.payload,
        },
      };

    case 'UI_ADD_TOAST':
      if (
        state.ui.toasts.some(
          (toast) => toast.type === action.payload.type && toast.message === action.payload.message
        )
      ) {
        return state;
      }
      return {
        ...state,
        ui: {
          ...state.ui,
          toasts: [...state.ui.toasts.slice(-3), action.payload],
        },
      };

    case 'UI_REMOVE_TOAST':
      return {
        ...state,
        ui: {
          ...state.ui,
          toasts: state.ui.toasts.filter((toast) => toast.id !== action.payload),
        },
      };

    case 'UI_SET_CONFIRM_DIALOG':
      return {
        ...state,
        ui: {
          ...state.ui,
          confirmDialog: action.payload,
        },
      };

    case 'UI_SET_THEME':
      return {
        ...state,
        ui: {
          ...state.ui,
          theme: action.payload,
        },
      };

    case 'UI_SET_SIDEBAR_OPEN':
      return {
        ...state,
        ui: {
          ...state.ui,
          sidebarOpen: action.payload,
        },
      };

    case 'UI_SET_API_ONLINE':
      return {
        ...state,
        ui: {
          ...state.ui,
          apiOnline: action.payload,
        },
      };

    case 'UI_CLEAR_MESSAGES':
      return {
        ...state,
        videos: {
          ...state.videos,
          error: null,
        },
        transcription: {
          ...state.transcription,
          error: null,
        },
        transcript: {
          ...state.transcript,
          error: null,
        },
        search: {
          ...state.search,
          error: null,
        },
        settings: {
          ...state.settings,
          error: null,
        },
      };

    default:
      return state;
  }
}

// Export initial state for convenience
export { initialAppState };
