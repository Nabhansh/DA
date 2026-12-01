import { useEffect, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProvider, useAppContext } from '../../context/AppContext';
import type { Segment, Video } from '../../context/types';
import { useDispatch } from '../../hooks';
import { server } from '../../test/server';
import { useTranscriptEditor } from './useTranscriptEditor';

const video: Video = {
  id: 'video-1',
  youtube_id: 'youtube-1',
  title: 'Transcript test video',
  status: 'completed',
  segment_count: 1,
};

const segment: Segment = {
  id: 'seg-1',
  segment_index: 0,
  start_seconds: 0,
  end_seconds: 5,
  text: 'Saved transcript',
  draft: 'Edited transcript',
};

function SeedTranscript() {
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch({ type: 'TRANSCRIPT_SET_SELECTED_VIDEO', payload: video });
    dispatch({ type: 'TRANSCRIPT_SET_SEGMENTS', payload: [segment] });
  }, [dispatch]);

  return null;
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <SeedTranscript />
      {children}
    </AppProvider>
  );
}

function useEditorAndState() {
  return { editor: useTranscriptEditor(), state: useAppContext().state };
}

describe('useTranscriptEditor', () => {
  afterEach(() => vi.useRealTimers());

  it('saves edited text and records the server version', async () => {
    const { result } = renderHook(() => useEditorAndState(), { wrapper });
    await waitFor(() => expect(result.current.editor.selectedVideo?.id).toBe(video.id));

    await act(async () => {
      await result.current.editor.saveSegment(segment);
    });

    expect(result.current.state.transcript.segments[0]).toMatchObject({
      text: 'Edited transcript',
      draft: 'Edited transcript',
    });
    expect(result.current.state.transcript.segmentVersions).toEqual({ [segment.id]: 1 });
    expect(result.current.state.transcript.autosaveStatus).toBe('saved');
  });

  it('preserves local edits and reports a version conflict', async () => {
    server.use(
      http.patch('*/api/videos/segments/:id', () =>
        HttpResponse.json({ detail: 'Conflict' }, { status: 409 })
      )
    );
    const { result } = renderHook(() => useEditorAndState(), { wrapper });
    await waitFor(() => expect(result.current.editor.selectedVideo?.id).toBe(video.id));

    await act(async () => {
      await result.current.editor.saveSegment(segment);
    });

    expect(result.current.state.transcript.segments[0]).toMatchObject({
      text: 'Saved transcript',
      draft: 'Edited transcript',
    });
    expect(result.current.state.transcript.autosaveStatus).toBe('failed');
    expect(result.current.state.transcript.autosaveError).toContain('Server has newer changes');
  });

  it('retries a transient save failure and saves the pending draft', async () => {
    let attempts = 0;
    server.use(
      http.patch('*/api/videos/segments/:id', () => {
        attempts += 1;
        return attempts === 1
          ? HttpResponse.json({ detail: 'Temporary failure' }, { status: 500 })
          : HttpResponse.json({ text: segment.draft, version: 4 });
      })
    );
    const { result } = renderHook(() => useEditorAndState(), { wrapper });
    await waitFor(() => expect(result.current.editor.selectedVideo?.id).toBe(video.id));

    await act(async () => {
      await result.current.editor.saveSegment(segment);
    });
    await waitFor(() => expect(attempts).toBe(2), { timeout: 3000 });
    await waitFor(() => expect(result.current.state.transcript.autosaveStatus).toBe('saved'));

    expect(result.current.state.transcript.segmentVersions).toEqual({ [segment.id]: 4 });
    expect(result.current.state.transcript.segments[0]?.draft).toBe('Edited transcript');
  });

  it('schedules edited drafts, supports undo/redo, and saves through the keyboard shortcut', async () => {
    const { result } = renderHook(() => useEditorAndState(), { wrapper });
    await waitFor(() => expect(result.current.editor.segments).toHaveLength(1));

    act(() => {
      result.current.editor.pushUndo(result.current.editor.segments);
      result.current.editor.updateSegmentDraft(segment.id, 'A newer draft');
    });
    act(() => result.current.editor.undo());
    expect(result.current.editor.segments[0]?.draft).toBe('Edited transcript');
    act(() => result.current.editor.redo());
    expect(result.current.editor.segments[0]?.draft).toBe('A newer draft');

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
    });
    await waitFor(() => expect(result.current.state.transcript.autosaveStatus).toBe('saved'));
    expect(result.current.state.transcript.segments[0]?.text).toBe('A newer draft');
  });

  it('reports export errors and safely ignores export without a selected video', async () => {
    server.use(
      http.get('*/api/export/:id/csv', () =>
        HttpResponse.json({ detail: 'Export unavailable' }, { status: 503 })
      )
    );
    const { result } = renderHook(() => useEditorAndState(), { wrapper });
    await waitFor(() => expect(result.current.editor.selectedVideo?.id).toBe(video.id));

    await act(async () => {
      await result.current.editor.exportTranscript('csv');
    });
    expect(result.current.state.ui.toasts.at(-1)).toMatchObject({
      type: 'error',
      message: 'Request failed with status code 503',
    });

    const withoutVideo = renderHook(() => useTranscriptEditor(), {
      wrapper: ({ children }) => <AppProvider>{children}</AppProvider>,
    });
    await act(async () => {
      await withoutVideo.result.current.exportTranscript('txt');
    });
    expect(withoutVideo.result.current.selectedVideo).toBeNull();
  });
});
