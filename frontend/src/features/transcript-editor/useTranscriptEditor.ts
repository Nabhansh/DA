// Transcript Editor feature hook

import { useCallback, useEffect, useRef } from 'react';
import axios from 'axios';
import { useAppContext, useDispatch } from '../../hooks';
import { videoApi } from '../../api/client';
import { getErrorMessage } from '../../api/client';
import type { Segment, Page } from '../../context/types';

const AUTOSAVE_DELAY_MS = 2000;
const AUTOSAVE_RETRY_DELAY_MS = 1000;

export function useTranscriptEditor() {
  const { state, showToast } = useAppContext();
  const dispatch = useDispatch();

  const selectedVideo = state.transcript.selectedVideo;
  const segments = state.transcript.segments;
  const loading = state.transcript.loading;
  const savingSegmentId = state.transcript.savingSegmentId;
  const undoStack = state.transcript.undoStack;
  const redoStack = state.transcript.redoStack;
  const canUndo = undoStack.length > 0;
  const canRedo = redoStack.length > 0;

  // Autosave state
  const autosaveStatus = state.transcript.autosaveStatus;
  const autosaveError = state.transcript.autosaveError;
  const autosaveRetryCount = state.transcript.autosaveRetryCount;
  const maxAutosaveRetries = state.transcript.maxAutosaveRetries;
  const segmentVersions = state.transcript.segmentVersions;

  // Refs for autosave debouncing and cleanup
  const autosaveTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const pendingAutosavesRef = useRef<Set<string>>(new Set());
  const segmentsRef = useRef(segments);
  const isMountedRef = useRef(true);
  const saveAbortControllersRef = useRef<Map<string, AbortController>>(new Map());

  useEffect(() => {
    segmentsRef.current = segments;
  }, [segments]);

  // Track mounted state
  useEffect(() => {
    isMountedRef.current = true;
    const timersRef = autosaveTimersRef;
    const controllersRef = saveAbortControllersRef;
    return () => {
      isMountedRef.current = false;
      // Clear all pending autosave timers on unmount
      timersRef.current.forEach((timer) => clearTimeout(timer));
      timersRef.current.clear();
      // Abort any in-flight save requests
      controllersRef.current.forEach((controller) => controller.abort());
      controllersRef.current.clear();
    };
  }, []);

  const saveSegment = useCallback(
    async (segment: Segment) => {
      pendingAutosavesRef.current.add(segment.id);
      // Abort any existing save for this segment
      const existingController = saveAbortControllersRef.current.get(segment.id);
      if (existingController) {
        existingController.abort();
      }

      const controller = new AbortController();
      saveAbortControllersRef.current.set(segment.id, controller);

      dispatch({ type: 'TRANSCRIPT_SAVE_SEGMENT_START', payload: segment.id });

      try {
        // Overwrite protection: include current version in request
        const currentVersion = segmentVersions[segment.id] || 0;
        const response = await videoApi.updateSegment(segment.id, segment.draft, currentVersion);

        // Check if component is still mounted and request wasn't aborted
        if (!isMountedRef.current || controller.signal.aborted) return;

        const newVersion = response.data.version || currentVersion + 1;
        pendingAutosavesRef.current.delete(segment.id);
        dispatch({
          type: 'TRANSCRIPT_SAVE_SEGMENT_SUCCESS',
          payload: { id: segment.id, text: segment.draft },
        });
        dispatch({
          type: 'TRANSCRIPT_AUTOSAVE_SUCCESS',
          payload: { id: segment.id, version: newVersion },
        });
        dispatch({
          type: 'TRANSCRIPT_SET_SEGMENT_VERSION',
          payload: { id: segment.id, version: newVersion },
        });
        showToast({ type: 'success', message: 'Transcript segment saved.' });
      } catch (error) {
        if (!isMountedRef.current || controller.signal.aborted) return;

        const message = getErrorMessage(error);

        // Check for version conflict (409)
        if (axios.isAxiosError(error) && error.response?.status === 409) {
          const conflictMessage = 'Server has newer changes. Please refresh to see latest.';
          pendingAutosavesRef.current.delete(segment.id);
          dispatch({ type: 'TRANSCRIPT_SAVE_SEGMENT_ERROR', payload: conflictMessage });
          dispatch({
            type: 'TRANSCRIPT_AUTOSAVE_CONFLICT',
            payload: { id: segment.id, error: conflictMessage },
          });
          showToast({ type: 'error', message: conflictMessage });
          return;
        }

        dispatch({ type: 'TRANSCRIPT_SAVE_SEGMENT_ERROR', payload: message });
        dispatch({
          type: 'TRANSCRIPT_AUTOSAVE_ERROR',
          payload: { id: segment.id, error: message },
        });
        showToast({ type: 'error', message });
      } finally {
        if (isMountedRef.current) {
          saveAbortControllersRef.current.delete(segment.id);
        }
      }
    },
    [dispatch, showToast, segmentVersions]
  );

  // Debounced autosave
  const scheduleAutosave = useCallback(
    (segment: Segment) => {
      // Clear existing timer for this segment
      const existingTimer = autosaveTimersRef.current.get(segment.id);
      if (existingTimer) {
        clearTimeout(existingTimer);
      }

      // Set new timer
      const timer = setTimeout(() => {
        autosaveTimersRef.current.delete(segment.id);
        if (isMountedRef.current && pendingAutosavesRef.current.has(segment.id)) {
          // Check if draft actually changed from saved version
          const currentSegment = segmentsRef.current.find((s) => s.id === segment.id);
          if (currentSegment && currentSegment.draft !== currentSegment.text) {
            dispatch({ type: 'TRANSCRIPT_AUTOSAVE_START', payload: segment.id });
            saveSegment({ ...currentSegment, draft: currentSegment.draft });
          } else {
            pendingAutosavesRef.current.delete(segment.id);
          }
        }
      }, AUTOSAVE_DELAY_MS);

      autosaveTimersRef.current.set(segment.id, timer);
      pendingAutosavesRef.current.add(segment.id);
    },
    [dispatch, saveSegment]
  );

  const updateSegmentDraft = useCallback(
    (id: string, draft: string) => {
      dispatch({ type: 'TRANSCRIPT_UPDATE_SEGMENT', payload: { id, draft } });
      // Schedule autosave for this segment
      const segment = state.transcript.segments.find((s) => s.id === id);
      if (segment) {
        scheduleAutosave({ ...segment, draft });
      }
    },
    [dispatch, state.transcript.segments, scheduleAutosave]
  );

  const pushUndo = useCallback(
    (segments: Segment[]) => {
      dispatch({ type: 'TRANSCRIPT_PUSH_UNDO', payload: segments });
    },
    [dispatch]
  );

  const undo = useCallback(() => {
    const previous = undoStack[undoStack.length - 1];
    dispatch({ type: 'TRANSCRIPT_UNDO' });
    previous?.forEach((segment) => {
      const current = segments.find((item) => item.id === segment.id);
      if (current?.draft !== segment.draft) scheduleAutosave(segment);
    });
  }, [dispatch, undoStack, segments, scheduleAutosave]);

  const redo = useCallback(() => {
    const next = redoStack[redoStack.length - 1];
    dispatch({ type: 'TRANSCRIPT_REDO' });
    next?.forEach((segment) => {
      const current = segments.find((item) => item.id === segment.id);
      if (current?.draft !== segment.draft) scheduleAutosave(segment);
    });
  }, [dispatch, redoStack, segments, scheduleAutosave]);

  const exportTranscript = useCallback(
    async (kind: 'txt' | 'csv') => {
      if (!selectedVideo) return;
      try {
        const response =
          kind === 'txt'
            ? await videoApi.exportTranscriptTxt(selectedVideo.id)
            : await videoApi.exportTranscriptCsv(selectedVideo.id);
        const blob = new Blob([response.data], {
          type: kind === 'txt' ? 'text/plain' : 'text/csv',
        });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${selectedVideo.youtube_id}.${kind}`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast({ type: 'success', message: `Exported as ${kind.toUpperCase()}` });
      } catch (error) {
        const message = getErrorMessage(error);
        showToast({ type: 'error', message });
      }
    },
    [selectedVideo, showToast]
  );

  const navigate = useCallback(
    (page: Page) => {
      dispatch({ type: 'UI_SET_PAGE', payload: page });
    },
    [dispatch]
  );

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Don't trigger if typing in an input/textarea
      const target = event.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        (event.key === 'y' || (event.key === 'z' && event.shiftKey))
      ) {
        event.preventDefault();
        redo();
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 's') {
        event.preventDefault();
        // Save all unsaved segments
        const unsavedSegments = segments.filter((s) => s.draft !== s.text);
        unsavedSegments.forEach((segment) => saveSegment(segment));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo, segments, saveSegment]);

  // Retry failed autosaves
  useEffect(() => {
    if (autosaveStatus === 'retrying' && autosaveRetryCount <= maxAutosaveRetries) {
      const timer = setTimeout(
        () => {
          dispatch({ type: 'TRANSCRIPT_AUTOSAVE_RETRY', payload: '' });
          // Find the segment that failed and retry
          const failedSegmentId = [...pendingAutosavesRef.current][0];
          if (failedSegmentId) {
            const segment = segments.find((s) => s.id === failedSegmentId);
            if (segment && segment.draft !== segment.text) {
              saveSegment(segment);
            }
          }
        },
        Math.min(AUTOSAVE_RETRY_DELAY_MS * 2 ** (autosaveRetryCount - 1), 4000)
      );

      return () => clearTimeout(timer);
    }
  }, [autosaveStatus, autosaveRetryCount, maxAutosaveRetries, dispatch, segments, saveSegment]);

  return {
    selectedVideo,
    segments,
    loading,
    savingSegmentId,
    canUndo,
    canRedo,
    // Autosave state
    autosaveStatus,
    autosaveError,
    autosaveRetryCount,
    maxAutosaveRetries,
    saveSegment,
    updateSegmentDraft,
    pushUndo,
    undo,
    redo,
    exportTranscript,
    navigate,
  };
}
