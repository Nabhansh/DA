import { useEffect, type ReactNode } from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import ConfirmDialog from '../../components/ConfirmDialog';
import { AppProvider, useAppContext } from '../../context/AppContext';
import type { Video } from '../../context/types';
import { useConfirm, useDispatch } from '../../hooks';
import { server } from '../../test/server';
import { Dashboard } from './Dashboard';
import { useDashboard } from './useDashboard';

const video: Video = {
  id: 'video-1',
  youtube_id: 'youtube-1',
  title: 'Dashboard test video',
  channel: 'Test channel',
  thumbnail_url: null,
  duration_seconds: 30,
  language: 'en',
  status: 'completed',
  model_used: 'base',
  created_at: '2026-01-01T00:00:00Z',
  segment_count: 1,
};

function ConfirmPrompt() {
  const { confirmDialog } = useConfirm();
  return confirmDialog ? <ConfirmDialog dialog={confirmDialog} /> : null;
}

function SelectVideo() {
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch({ type: 'VIDEOS_SET_SELECTED', payload: video });
  }, [dispatch]);

  return null;
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <ConfirmPrompt />
      <SelectVideo />
      {children}
    </AppProvider>
  );
}

describe('useDashboard', () => {
  it('counts completed and processing videos and applies the selected filter', async () => {
    const processingVideo = { ...video, id: 'processing', status: 'processing' };
    const failedVideo = { ...video, id: 'failed', status: 'failed' };
    server.use(
      http.get('*/api/videos/', () => HttpResponse.json([video, processingVideo, failedVideo]))
    );
    const { result } = renderHook(() => useDashboard(), { wrapper });
    await waitFor(() => expect(result.current.videos).toHaveLength(3));

    expect(result.current.completedCount).toBe(1);
    expect(result.current.workingCount).toBe(1);
    expect(result.current.visibleVideos).toHaveLength(3);
    act(() => result.current.setFilter('failed'));
    expect(result.current.visibleVideos.map((item) => item.id)).toEqual(['failed']);
  });

  it('surfaces library loading failures and reports an explicit refresh error', async () => {
    server.use(
      http.get('*/api/videos/', () =>
        HttpResponse.json({ detail: 'Library unavailable' }, { status: 503 })
      ),
      http.get('*/api/videos/:id/segments', () =>
        HttpResponse.json({ detail: 'Transcript unavailable' }, { status: 503 })
      )
    );
    const { result } = renderHook(
      () => ({
        dashboard: useDashboard(),
        state: useAppContext().state,
      }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.dashboard.error).toBeTruthy());

    await act(async () => {
      await result.current.dashboard.loadVideos();
    });
    await act(async () => {
      await result.current.dashboard.openTranscript(video);
    });

    expect(result.current.dashboard.error).toBeTruthy();
    expect(result.current.state.transcript.error).toBeTruthy();
    expect(result.current.state.ui.toasts.at(-1)?.type).toBe('error');
  });

  it('keeps a cancelled deletion and clears selected transcript state after confirmation', async () => {
    let remainingVideos = [video];
    let deleteRequests = 0;
    server.use(
      http.get('*/api/videos/', () => HttpResponse.json(remainingVideos)),
      http.delete('*/api/videos/:id', ({ params }) => {
        deleteRequests += 1;
        remainingVideos = remainingVideos.filter((item) => item.id !== params.id);
        return HttpResponse.json({ deleted: true });
      })
    );
    const { result } = renderHook(
      () => ({
        dashboard: useDashboard(),
        state: useAppContext().state,
      }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.dashboard.videos).toHaveLength(1));

    let pendingDeletion = Promise.resolve();
    act(() => {
      pendingDeletion = result.current.dashboard.deleteVideo(video);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await act(async () => pendingDeletion);
    expect(deleteRequests).toBe(0);

    act(() => {
      pendingDeletion = result.current.dashboard.deleteVideo(video);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await act(async () => pendingDeletion);

    expect(deleteRequests).toBe(1);
    expect(result.current.dashboard.videos).toEqual([]);
    expect(result.current.state.videos.selectedVideo).toBeNull();
    expect(result.current.state.ui.page).toBe('library');
    expect(result.current.state.ui.toasts.at(-1)?.message).toBe('Video and transcript deleted');
  });

  it('surfaces a deletion error and keeps the selected video', async () => {
    server.use(
      http.get('*/api/videos/', () => HttpResponse.json([video])),
      http.delete('*/api/videos/:id', () =>
        HttpResponse.json({ detail: 'Delete unavailable' }, { status: 503 })
      )
    );
    const { result } = renderHook(
      () => ({
        dashboard: useDashboard(),
        state: useAppContext().state,
      }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.dashboard.videos).toHaveLength(1));

    let deletion = Promise.resolve();
    act(() => {
      deletion = result.current.dashboard.deleteVideo(video);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await act(async () => deletion);

    expect(result.current.dashboard.error).toBeTruthy();
    expect(result.current.state.videos.selectedVideo?.id).toBe(video.id);
    expect(result.current.state.ui.toasts.at(-1)?.type).toBe('error');
  });

  it('shows the empty dashboard state and navigates to transcription from its action', async () => {
    server.use(http.get('*/api/videos/', () => HttpResponse.json([])));
    function PageProbe() {
      return <output data-testid='page'>{useAppContext().state.ui.page}</output>;
    }

    render(
      <AppProvider>
        <PageProbe />
        <Dashboard />
      </AppProvider>
    );
    expect(await screen.findByText('Your library is empty')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add your first video' }));
    await waitFor(() => expect(screen.getByTestId('page')).toHaveTextContent('new'));
  });
});
