// New Transcription feature hook

import { useCallback, useRef, useEffect } from 'react';
import { useAppContext, useDispatch } from '../../hooks';
import { transcriptionApi, videoApi } from '../../api/client';
import { getErrorMessage } from '../../api/client';
import type { Page } from '../../context/types';
import type { Job } from '../../context/types';

const MODELS = [
  { value: 'tiny', label: 'Tiny', detail: 'Fastest' },
  { value: 'base', label: 'Base', detail: 'Balanced' },
  { value: 'small', label: 'Small', detail: 'More accurate' },
  { value: 'medium', label: 'Medium', detail: 'High accuracy' },
  { value: 'large-v3', label: 'Large v3', detail: 'Best accuracy' },
];

export function useNewTranscription() {
  const { state, showToast } = useAppContext();
  const dispatch = useDispatch();

  const model = state.settings.settings.model;
  const device = state.settings.settings.device;
  const job = state.transcription.job;
  const loading = state.transcription.loading;
  const pollTimer = state.transcription.pollTimer;
  const pollTimerRef = useRef<number | null>(pollTimer);

  const canCancel = job && !['completed', 'failed', 'cancelled'].includes(job.status);

  // Sync pollTimerRef with state
  useEffect(() => {
    pollTimerRef.current = state.transcription.pollTimer;
  }, [state.transcription.pollTimer]);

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

  const watchJob = useCallback(
    (jobId: string) => {
      if (pollTimerRef.current !== null) window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = window.setInterval(async () => {
        try {
          const result = await transcriptionApi.jobStatus(jobId);
          const nextJob = result.data as Job;
          dispatch({ type: 'TRANSCRIPTION_SET_JOB', payload: nextJob });
          if (['completed', 'failed', 'cancelled'].includes(nextJob.status)) {
            if (pollTimerRef.current !== null) window.clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
            dispatch({ type: 'TRANSCRIPTION_SET_POLL_TIMER', payload: null });
            await loadVideos(true);
            if (nextJob.status === 'completed')
              showToast({
                type: 'success',
                message: 'Transcription completed. Your transcript is ready in the library.',
              });
            if (nextJob.status === 'failed')
              showToast({
                type: 'error',
                message: nextJob.error_message || 'Transcription failed.',
              });
            if (nextJob.status === 'cancelled')
              showToast({ type: 'info', message: 'Transcription was cancelled.' });
          }
        } catch (error) {
          if (pollTimerRef.current !== null) window.clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
          dispatch({ type: 'TRANSCRIPTION_SET_POLL_TIMER', payload: null });
          const message = getErrorMessage(error);
          showToast({ type: 'error', message });
        }
      }, 1800);
      dispatch({ type: 'TRANSCRIPTION_SET_POLL_TIMER', payload: pollTimerRef.current });
    },
    [dispatch, loadVideos, showToast]
  );

  const startTranscription = useCallback(
    async (url: string, model: string, device: string) => {
      if (!url.trim()) return;
      dispatch({ type: 'UI_CLEAR_MESSAGES' });
      dispatch({ type: 'TRANSCRIPTION_SET_LOADING', payload: true });
      dispatch({ type: 'TRANSCRIPTION_SET_JOB', payload: null });
      try {
        const response = await transcriptionApi.start(url.trim(), model, device);
        const newJob: Job = {
          id: response.data.job_id,
          video_id: response.data.video_id,
          status: 'pending',
          progress: 0,
          current_step: 'Queued for processing',
        };
        dispatch({ type: 'TRANSCRIPTION_SET_JOB', payload: newJob });
        showToast({
          type: 'info',
          message: 'Transcription queued. The first model download may take several minutes.',
        });
        watchJob(newJob.id);
      } catch (error) {
        const message = getErrorMessage(error);
        dispatch({ type: 'TRANSCRIPTION_SET_ERROR', payload: message });
        showToast({ type: 'error', message });
      } finally {
        dispatch({ type: 'TRANSCRIPTION_SET_LOADING', payload: false });
      }
    },
    [dispatch, showToast, watchJob]
  );

  const cancelJob = useCallback(async () => {
    if (!job) return;
    try {
      await transcriptionApi.cancel(job.id);
      showToast({
        type: 'info',
        message: 'Cancellation requested. The worker will stop at the next safe checkpoint.',
      });
    } catch (error) {
      const message = getErrorMessage(error);
      showToast({ type: 'error', message });
    }
  }, [job, showToast]);

  const retryJob = useCallback(async () => {
    if (!job) return;
    try {
      await transcriptionApi.retry(job.id);
      dispatch({ type: 'TRANSCRIPTION_SET_ERROR', payload: null });
      showToast({ type: 'success', message: 'Retry started.' });
      dispatch({
        type: 'TRANSCRIPTION_UPDATE_JOB',
        payload: { status: 'pending', progress: 0, error_message: null },
      });
      watchJob(job.id);
    } catch (error) {
      const message = getErrorMessage(error);
      showToast({ type: 'error', message });
    }
  }, [job, dispatch, showToast, watchJob]);

  const navigate = useCallback(
    (page: Page) => {
      dispatch({ type: 'UI_SET_PAGE', payload: page });
      if (page === 'library' || page === 'dashboard') loadVideos(true);
    },
    [dispatch, loadVideos]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pollTimerRef.current !== null) window.clearInterval(pollTimerRef.current);
    };
  }, []);

  return {
    MODELS,
    model,
    setModel: (m: string) =>
      dispatch({ type: 'SETTINGS_SET', payload: { ...state.settings.settings, model: m } }),
    device,
    setDevice: (d: string) =>
      dispatch({ type: 'SETTINGS_SET', payload: { ...state.settings.settings, device: d } }),
    job,
    loading,
    canCancel,
    startTranscription,
    cancelJob,
    retryJob,
    navigate,
  };
}
