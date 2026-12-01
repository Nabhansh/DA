import { describe, expect, it, vi } from 'vitest';
import { appReducer } from './appReducer';
import { initialAppState, type AppAction, type Segment, type Video } from '../context/types';

const video: Video = {
  id: 'v1',
  youtube_id: 'abcdefghijk',
  title: 'A video',
  status: 'completed',
  segment_count: 1,
};
const segment: Segment = {
  id: 's1',
  segment_index: 0,
  start_seconds: 0,
  end_seconds: 5,
  text: 'saved text',
  draft: 'saved text',
};
const reduce = (state: typeof initialAppState, action: AppAction) => appReducer(state, action);

describe('notification queue', () => {
  it('deduplicates identical visible notifications and keeps the queue bounded', () => {
    const first = appReducer(initialAppState, {
      type: 'UI_ADD_TOAST',
      payload: { id: '1', type: 'error', message: 'Network error' },
    });
    const duplicate = appReducer(first, {
      type: 'UI_ADD_TOAST',
      payload: { id: '2', type: 'error', message: 'Network error' },
    });
    expect(duplicate).toBe(first);
    const withMore = ['2', '3', '4', '5'].reduce(
      (state, id) =>
        appReducer(state, {
          type: 'UI_ADD_TOAST',
          payload: { id, type: 'info', message: `Notice ${id}` },
        }),
      duplicate
    );
    expect(withMore.ui.toasts).toHaveLength(4);
    expect(withMore.ui.toasts[withMore.ui.toasts.length - 1]?.id).toBe('5');
  });
});

describe('application state transitions', () => {
  it('updates video data, selection, filters, loading and errors immutably', () => {
    let state = reduce(initialAppState, { type: 'VIDEOS_SET', payload: [video] });
    expect(state.videos.videos).toEqual([video]);
    expect(state.videos.loading).toBe(false);

    state = reduce(state, {
      type: 'VIDEOS_UPDATE',
      payload: { id: video.id, updates: { title: 'Updated' } },
    });
    expect(state.videos.videos[0]?.title).toBe('Updated');
    state = reduce(state, { type: 'VIDEOS_SET_SELECTED', payload: state.videos.videos[0] ?? null });
    state = reduce(state, { type: 'VIDEOS_ADD', payload: { ...video, id: 'v2' } });
    expect(state.videos.videos.map((item) => item.id)).toEqual(['v2', 'v1']);
    expect(state.videos.selectedVideo?.title).toBe('Updated');
    state = reduce(state, { type: 'VIDEOS_SET_FILTER', payload: 'failed' });
    state = reduce(state, { type: 'VIDEOS_SET_LOADING', payload: true });
    state = reduce(state, { type: 'VIDEOS_SET_ERROR', payload: 'offline' });
    expect(state.videos).toMatchObject({ filter: 'failed', loading: false, error: 'offline' });
    state = reduce(state, { type: 'VIDEOS_REMOVE', payload: 'v1' });
    expect(state.videos.selectedVideo).toBeNull();
    expect(state.videos.videos.map((item) => item.id)).toEqual(['v2']);
  });

  it('handles transcription job lifecycle with and without an active job', () => {
    const job = { id: 'j1', video_id: 'v1', status: 'processing', progress: 25 } as const;
    let state = reduce(initialAppState, {
      type: 'TRANSCRIPTION_UPDATE_JOB',
      payload: { progress: 10 },
    });
    expect(state.transcription.job).toBeNull();
    state = reduce(state, { type: 'TRANSCRIPTION_SET_JOB', payload: job });
    state = reduce(state, { type: 'TRANSCRIPTION_UPDATE_JOB', payload: { progress: 60 } });
    state = reduce(state, { type: 'TRANSCRIPTION_SET_LOADING', payload: true });
    state = reduce(state, { type: 'TRANSCRIPTION_SET_POLL_TIMER', payload: 42 });
    expect(state.transcription).toMatchObject({
      job: { progress: 60 },
      loading: true,
      pollTimer: 42,
    });
    state = reduce(state, { type: 'TRANSCRIPTION_SET_ERROR', payload: 'failed request' });
    expect(state.transcription).toMatchObject({ loading: false, error: 'failed request' });
  });

  it('preserves current saved text while restoring transcript drafts and tracking retry state', () => {
    let state = reduce(initialAppState, { type: 'TRANSCRIPT_SET_SEGMENTS', payload: [segment] });
    state = reduce(state, { type: 'TRANSCRIPT_PUSH_UNDO', payload: [segment] });
    state = reduce(state, {
      type: 'TRANSCRIPT_UPDATE_SEGMENT',
      payload: { id: 's1', draft: 'draft edit' },
    });
    state = reduce(state, {
      type: 'TRANSCRIPT_SAVE_SEGMENT_SUCCESS',
      payload: { id: 's1', text: 'saved newer' },
    });
    state = reduce(state, { type: 'TRANSCRIPT_UNDO' });
    expect(state.transcript.segments[0]).toMatchObject({
      text: 'saved newer',
      draft: 'saved text',
    });
    state = reduce(state, { type: 'TRANSCRIPT_REDO' });
    expect(state.transcript.segments[0]).toMatchObject({
      text: 'saved newer',
      draft: 'draft edit',
    });
    state = reduce(state, { type: 'TRANSCRIPT_SAVE_SEGMENT_START', payload: 's1' });
    state = reduce(state, { type: 'TRANSCRIPT_SAVE_SEGMENT_ERROR', payload: 'network' });
    state = reduce(state, { type: 'TRANSCRIPT_AUTOSAVE_START', payload: 's1' });
    state = reduce(state, {
      type: 'TRANSCRIPT_AUTOSAVE_ERROR',
      payload: { id: 's1', error: 'retry' },
    });
    expect(state.transcript).toMatchObject({ autosaveStatus: 'retrying', autosaveRetryCount: 1 });
    state = reduce(state, {
      type: 'TRANSCRIPT_AUTOSAVE_CONFLICT',
      payload: { id: 's1', error: 'conflict' },
    });
    state = reduce(state, { type: 'TRANSCRIPT_AUTOSAVE_RETRY', payload: 's1' });
    state = reduce(state, {
      type: 'TRANSCRIPT_AUTOSAVE_SUCCESS',
      payload: { id: 's1', version: 3 },
    });
    expect(state.transcript).toMatchObject({
      autosaveStatus: 'saved',
      autosaveRetryCount: 0,
      segmentVersions: { s1: 3 },
    });
    state = reduce(state, {
      type: 'TRANSCRIPT_SET_SEGMENT_VERSION',
      payload: { id: 's2', version: 8 },
    });
    state = reduce(state, { type: 'TRANSCRIPT_CLEAR_HISTORY' });
    expect(state.transcript).toMatchObject({
      undoStack: [],
      redoStack: [],
      segmentVersions: { s1: 3, s2: 8 },
    });
  });

  it('clears transcript when switching videos and handles empty undo/redo stacks', () => {
    const populated = {
      ...initialAppState,
      transcript: { ...initialAppState.transcript, segments: [segment], undoStack: [[segment]] },
    };
    const videoState = reduce(populated, { type: 'TRANSCRIPT_SET_SELECTED_VIDEO', payload: video });
    expect(videoState.transcript).toMatchObject({
      selectedVideo: video,
      segments: [],
      loading: true,
      undoStack: [],
      redoStack: [],
    });
    expect(reduce(initialAppState, { type: 'TRANSCRIPT_UNDO' })).toBe(initialAppState);
    expect(reduce(initialAppState, { type: 'TRANSCRIPT_REDO' })).toBe(initialAppState);
    expect(
      reduce(videoState, { type: 'TRANSCRIPT_SET_LOADING', payload: false }).transcript.loading
    ).toBe(false);
    expect(
      reduce(videoState, { type: 'TRANSCRIPT_SET_ERROR', payload: 'no transcript' }).transcript
        .error
    ).toBe('no transcript');
  });

  it('manages query results, duplicate history, history limits, and pagination', () => {
    let state = reduce(initialAppState, { type: 'SEARCH_SET_QUERY', payload: 'alpha' });
    state = reduce(state, { type: 'SEARCH_SET_LOADING', payload: true });
    state = reduce(state, { type: 'SEARCH_SET_ERROR', payload: 'offline' });
    expect(state.search).toMatchObject({ loading: false, error: 'offline' });
    const historyItem = { query: 'alpha', timestamp: 1, resultCount: 2 };
    state = reduce(state, { type: 'SEARCH_ADD_HISTORY', payload: historyItem });
    const duplicate = reduce(state, {
      type: 'SEARCH_ADD_HISTORY',
      payload: { ...historyItem, timestamp: 2 },
    });
    expect(duplicate.search.history).toBe(state.search.history);
    state = reduce(state, {
      type: 'SEARCH_SET_HISTORY',
      payload: [historyItem, { ...historyItem, query: 'beta' }],
    });
    state = reduce(state, { type: 'SEARCH_REMOVE_HISTORY_ITEM', payload: 'alpha' });
    state = reduce(state, { type: 'SEARCH_SET_CONTROLLER', payload: new AbortController() });
    state = reduce(state, { type: 'SEARCH_SET_PAGE', payload: 2 });
    state = reduce(state, { type: 'SEARCH_SET_HAS_MORE', payload: true });
    expect(state.search).toMatchObject({
      history: [{ query: 'beta' }],
      currentPage: 2,
      hasMore: true,
    });
    state = reduce(state, { type: 'SEARCH_RESET_PAGINATION' });
    state = reduce(state, { type: 'SEARCH_SET_RESULTS', payload: [] });
    state = reduce(state, { type: 'SEARCH_CLEAR_HISTORY' });
    expect(state.search).toMatchObject({
      currentPage: 0,
      hasMore: false,
      history: [],
      loading: false,
    });
  });

  it('updates settings and UI state and clears errors across slices', () => {
    let state = reduce(initialAppState, { type: 'SETTINGS_SET_LOADING', payload: true });
    state = reduce(state, { type: 'SETTINGS_SET_ERROR', payload: 'save failed' });
    expect(state.settings).toMatchObject({ loading: false, error: 'save failed' });
    state = reduce(state, {
      type: 'SETTINGS_SET',
      payload: { model: 'tiny', device: 'cpu', download_dir: '/tmp' },
    });
    state = reduce(state, { type: 'UI_SET_PAGE', payload: 'settings' });
    state = reduce(state, { type: 'UI_SET_THEME', payload: 'light' });
    state = reduce(state, { type: 'UI_SET_SIDEBAR_OPEN', payload: false });
    state = reduce(state, { type: 'UI_SET_API_ONLINE', payload: true });
    state = reduce(state, {
      type: 'UI_SET_CONFIRM_DIALOG',
      payload: {
        isOpen: true,
        title: 'Confirm',
        message: 'Continue?',
        onConfirm: vi.fn(),
        onCancel: vi.fn(),
      },
    });
    expect(state.ui).toMatchObject({
      page: 'settings',
      theme: 'light',
      sidebarOpen: false,
      apiOnline: true,
      confirmDialog: { isOpen: true },
    });
    state = reduce(state, { type: 'UI_REMOVE_TOAST', payload: 'missing' });
    state = {
      ...state,
      videos: { ...state.videos, error: 'v' },
      transcription: { ...state.transcription, error: 't' },
      transcript: { ...state.transcript, error: 'e' },
      search: { ...state.search, error: 's' },
      settings: { ...state.settings, error: 'p' },
    };
    state = reduce(state, { type: 'UI_CLEAR_MESSAGES' });
    expect([
      state.videos.error,
      state.transcription.error,
      state.transcript.error,
      state.search.error,
      state.settings.error,
    ]).toEqual([null, null, null, null, null]);
    expect(reduce(initialAppState, { type: 'UNKNOWN' } as unknown as AppAction)).toBe(
      initialAppState
    );
  });
});
