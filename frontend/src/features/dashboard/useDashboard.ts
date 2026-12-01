// Dashboard feature hook

import { useCallback, useEffect, useRef } from 'react';
import { useAppContext, useDispatch, useConfirm } from '../../hooks';
import { videoApi } from '../../api/client';
import { getErrorMessage } from '../../api/client';
import type { Page } from '../../context/types';
import type { Video, AppDispatch, Toast } from '../../context/types';

// Standalone function for loading videos (can be used outside React context)
export async function loadVideos(
  dispatch: AppDispatch,
  showToast: (toast: Omit<Toast, 'id'>) => void,
  quiet = false
) {
  try {
    const response = await videoApi.list();
    dispatch({ type: 'VIDEOS_SET', payload: response.data });
    if (!quiet) showToast({ type: 'success', message: 'Library refreshed' });
  } catch (error) {
    const message = getErrorMessage(error);
    dispatch({ type: 'VIDEOS_SET_ERROR', payload: message });
    if (!quiet) showToast({ type: 'error', message });
  }
}

export function useDashboard() {
  const { state, showToast } = useAppContext();
  const dispatch = useDispatch();
  const { showConfirm } = useConfirm();
  const initialLoadStartedRef = useRef(false);

  const videos = state.videos.videos;
  const selectedVideo = state.videos.selectedVideo;
  const filter = state.videos.filter;
  const loading = state.videos.loading;
  const error = state.videos.error;

  const completedCount = videos.filter((video) => video.status === 'completed').length;
  const workingCount = videos.filter((video) =>
    ['pending', 'downloading', 'processing', 'transcribing', 'indexing'].includes(video.status)
  ).length;
  const visibleVideos =
    filter === 'all' ? videos : videos.filter((video) => video.status === filter);

  const loadVideos = useCallback(
    async (quiet = false) => {
      try {
        const response = await videoApi.list();
        dispatch({ type: 'VIDEOS_SET', payload: response.data });
        if (!quiet) showToast({ type: 'success', message: 'Library refreshed' });
      } catch (error) {
        const message = getErrorMessage(error);
        dispatch({ type: 'VIDEOS_SET_ERROR', payload: message });
        if (!quiet) showToast({ type: 'error', message });
      }
    },
    [dispatch, showToast]
  );

  // Fetch the library when the dashboard mounts so the overview reflects persisted data.
  useEffect(() => {
    if (initialLoadStartedRef.current) return;
    initialLoadStartedRef.current = true;
    void loadVideos(true);
  }, [loadVideos]);

  const setFilter = useCallback(
    (newFilter: typeof filter) => {
      dispatch({ type: 'VIDEOS_SET_FILTER', payload: newFilter });
    },
    [dispatch]
  );

  const openTranscript = useCallback(
    async (video: Video) => {
      dispatch({ type: 'TRANSCRIPT_SET_SELECTED_VIDEO', payload: video });
      dispatch({ type: 'UI_SET_PAGE', payload: 'transcript' });
      try {
        const response = await videoApi.segments(video.id);
        const segments = response.data.map(
          (item: {
            id: string;
            segment_index: number;
            start_seconds: number;
            end_seconds: number;
            text: string;
            edited_text?: string | null;
            confidence?: number | null;
          }) => ({
            ...item,
            draft: item.edited_text || item.text,
          })
        );
        dispatch({ type: 'TRANSCRIPT_SET_SEGMENTS', payload: segments });
      } catch (error) {
        const message = getErrorMessage(error);
        dispatch({ type: 'TRANSCRIPT_SET_ERROR', payload: message });
        showToast({ type: 'error', message });
      }
    },
    [dispatch, showToast]
  );

  const deleteVideo = useCallback(
    async (video: Video) => {
      const confirmed = await showConfirm({
        title: 'Delete video and transcript?',
        message: `Delete "${video.title}" and its transcript? This cannot be undone.`,
        variant: 'danger',
      });
      if (!confirmed) return;

      try {
        await videoApi.delete(video.id);
        dispatch({ type: 'VIDEOS_REMOVE', payload: video.id });
        if (selectedVideo?.id === video.id) {
          dispatch({ type: 'VIDEOS_SET_SELECTED', payload: null });
          dispatch({ type: 'TRANSCRIPT_SET_SEGMENTS', payload: [] });
          dispatch({ type: 'UI_SET_PAGE', payload: 'library' });
        }
        await loadVideos(true);
        showToast({ type: 'success', message: 'Video and transcript deleted' });
      } catch (error) {
        const message = getErrorMessage(error);
        dispatch({ type: 'VIDEOS_SET_ERROR', payload: message });
        showToast({ type: 'error', message });
      }
    },
    [dispatch, loadVideos, selectedVideo, showToast, showConfirm]
  );

  const navigate = useCallback(
    (page: Page) => {
      dispatch({ type: 'UI_SET_PAGE', payload: page });
      if (page === 'library') loadVideos(true);
    },
    [dispatch, loadVideos]
  );

  return {
    videos,
    selectedVideo,
    filter,
    loading,
    error,
    completedCount,
    workingCount,
    visibleVideos,
    loadVideos,
    setFilter,
    openTranscript,
    deleteVideo,
    navigate,
  };
}
