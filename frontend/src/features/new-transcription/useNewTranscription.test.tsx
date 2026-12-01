import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProvider, useAppContext } from '../../context/AppContext';
import { server } from '../../test/server';
import { useNewTranscription } from './useNewTranscription';

function wrapper({ children }: { children: React.ReactNode }) {
  return <AppProvider>{children}</AppProvider>;
}

describe('useNewTranscription', () => {
  afterEach(() => vi.useRealTimers());

  it('ignores empty URLs, starts a job, allows cancellation and clears its polling timer', async () => {
    vi.useFakeTimers();
    const { result, unmount } = renderHook(() => useNewTranscription(), { wrapper });
    await act(async () => result.current.startTranscription('  ', 'base', 'auto'));
    expect(result.current.job).toBeNull();

    await act(async () =>
      result.current.startTranscription(' https://youtu.be/example ', 'base', 'auto')
    );
    expect(result.current.job?.status).toBe('pending');
    expect(result.current.canCancel).toBe(true);
    await act(async () => result.current.cancelJob());
    unmount();
  });

  it('reports start failures and clears the loading state', async () => {
    server.use(
      http.post('*/api/transcription/start', () =>
        HttpResponse.json({ detail: 'Invalid YouTube URL' }, { status: 400 })
      )
    );
    const { result } = renderHook(() => useNewTranscription(), { wrapper });
    await act(async () =>
      result.current.startTranscription('https://example.invalid/video', 'base', 'auto')
    );
    expect(result.current.job).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('retries a failed job and polls until completion', async () => {
    let polls = 0;
    server.use(
      http.get('*/api/transcription/job/:id', ({ params }) => {
        polls += 1;
        return HttpResponse.json({
          id: params.id,
          video_id: 'video-1',
          status: polls === 1 ? 'failed' : 'completed',
          progress: polls === 1 ? 0.4 : 1,
          current_step: polls === 1 ? 'Download failed' : 'Completed',
          error_message: null,
          retry_count: polls === 1 ? 0 : 1,
        });
      })
    );
    const { result, unmount } = renderHook(() => useNewTranscription(), { wrapper });
    await act(async () =>
      result.current.startTranscription('https://youtu.be/example', 'base', 'auto')
    );
    await waitFor(() => expect(result.current.job?.status).toBe('failed'), { timeout: 3000 });
    expect(result.current.canCancel).toBe(false);

    await act(async () => result.current.retryJob());
    expect(result.current.job?.status).toBe('pending');
    await waitFor(() => expect(result.current.job?.status).toBe('completed'), { timeout: 3000 });
    expect(polls).toBe(2);
    unmount();
  }, 10_000);

  it('stops polling when a job is cancelled', async () => {
    server.use(
      http.get('*/api/transcription/job/:id', ({ params }) =>
        HttpResponse.json({
          id: params.id,
          video_id: 'video-1',
          status: 'cancelled',
          progress: 0.4,
        })
      )
    );
    const { result, unmount } = renderHook(
      () => ({ feature: useNewTranscription(), state: useAppContext().state }),
      { wrapper }
    );
    await act(async () =>
      result.current.feature.startTranscription('https://youtu.be/example', 'base', 'auto')
    );

    await waitFor(
      () =>
        expect(
          result.current.state.ui.toasts.some((toast) => toast.message.includes('was cancelled'))
        ).toBe(true),
      { timeout: 3000 }
    );
    expect(result.current.state.transcription.pollTimer).toBeNull();
    unmount();
  }, 10_000);

  it('surfaces cancellation and retry request failures without losing the job', async () => {
    server.use(
      http.post('*/api/transcription/job/:id/cancel', () =>
        HttpResponse.json({ detail: 'Cancellation unavailable' }, { status: 503 })
      ),
      http.post('*/api/transcription/job/:id/retry', () =>
        HttpResponse.json({ detail: 'Retry unavailable' }, { status: 503 })
      )
    );
    const { result, unmount } = renderHook(
      () => ({ feature: useNewTranscription(), state: useAppContext().state }),
      { wrapper }
    );
    await act(async () =>
      result.current.feature.startTranscription('https://youtu.be/example', 'base', 'auto')
    );

    await act(async () => result.current.feature.cancelJob());
    await act(async () => result.current.feature.retryJob());

    expect(result.current.feature.job?.status).toBe('pending');
    expect(result.current.state.ui.toasts.filter((toast) => toast.type === 'error')).toHaveLength(
      2
    );
    unmount();
  });

  it('ignores job controls without a job and stops polling after a status request error', async () => {
    let polls = 0;
    server.use(
      http.get('*/api/transcription/job/:id', () => {
        polls += 1;
        return HttpResponse.json({ detail: 'Status unavailable' }, { status: 503 });
      })
    );
    const { result, unmount } = renderHook(
      () => ({ feature: useNewTranscription(), state: useAppContext().state }),
      { wrapper }
    );

    await act(async () => {
      await result.current.feature.cancelJob();
      await result.current.feature.retryJob();
    });
    expect(result.current.state.ui.toasts).toEqual([]);

    await act(async () =>
      result.current.feature.startTranscription('https://youtu.be/example', 'base', 'auto')
    );
    await waitFor(() => expect(polls).toBe(1), { timeout: 5000 });
    await waitFor(
      () =>
        expect(result.current.state.ui.toasts.some((toast) => toast.type === 'error')).toBe(true),
      { timeout: 1000 }
    );
    expect(result.current.state.transcription.pollTimer).toBeNull();
    await act(async () => result.current.feature.navigate('library'));
    expect(result.current.state.ui.page).toBe('library');
    await act(async () => result.current.feature.navigate('settings'));
    expect(result.current.state.ui.page).toBe('settings');
    unmount();
  }, 10_000);
});
