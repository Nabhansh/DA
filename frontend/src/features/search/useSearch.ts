import { useCallback, useEffect, useRef } from 'react';
import { useAppContext, useDispatch } from '../../hooks';
import { getErrorMessage, searchApi } from '../../api/client';

const DEFAULT_DEBOUNCE_MS = 350;

export function useSearchFeature(debounceMs = DEFAULT_DEBOUNCE_MS) {
  const { state, showToast } = useAppContext();
  const dispatch = useDispatch();
  const {
    query,
    results,
    loading,
    error,
    history,
    currentPage,
    pageSize,
    hasMore,
    maxHistorySize,
  } = state.search;
  const timerRef = useRef<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const sequenceRef = useRef(0);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(new Set<string>());
  const resultsRef = useRef(results);
  useEffect(() => {
    resultsRef.current = results;
  }, [results]);

  const cancel = useCallback(() => {
    sequenceRef.current++;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    controllerRef.current?.abort();
    controllerRef.current = null;
    dispatch({ type: 'SEARCH_SET_LOADING', payload: false });
  }, [dispatch]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancel();
    };
  }, [cancel]);

  const execute = useCallback(
    async (term: string, page = 0, append = false) => {
      if (term.trim().length < 2) return;
      const requestKey = `${term.trim().toLowerCase()}|${page}`;
      if (inFlightRef.current.has(requestKey)) return;
      if (!append) {
        controllerRef.current?.abort();
      }
      const controller = new AbortController();
      controllerRef.current = controller;
      const sequence = ++sequenceRef.current;
      inFlightRef.current.add(requestKey);
      dispatch({ type: 'SEARCH_SET_LOADING', payload: true });
      dispatch({ type: 'SEARCH_SET_ERROR', payload: null });
      try {
        const response = await searchApi.search(
          term,
          undefined,
          undefined,
          pageSize,
          page * pageSize,
          { signal: controller.signal }
        );
        if (!mountedRef.current || controller.signal.aborted || sequence !== sequenceRef.current)
          return;
        const incoming = (response.data.results || []) as typeof results;
        const combined = append ? [...resultsRef.current, ...incoming] : incoming;
        const unique = [...new Map(combined.map((item) => [item.segment_id, item])).values()];
        resultsRef.current = unique;
        dispatch({ type: 'SEARCH_SET_RESULTS', payload: unique });
        dispatch({ type: 'SEARCH_SET_HAS_MORE', payload: incoming.length === pageSize });
        dispatch({ type: 'SEARCH_SET_PAGE', payload: page });
      } catch (err) {
        if (!mountedRef.current || controller.signal.aborted || sequence !== sequenceRef.current)
          return;
        const message = getErrorMessage(err);
        dispatch({ type: 'SEARCH_SET_ERROR', payload: message });
        showToast({ type: 'error', message });
      } finally {
        inFlightRef.current.delete(requestKey);
        if (mountedRef.current && !controller.signal.aborted && sequence === sequenceRef.current) {
          dispatch({ type: 'SEARCH_SET_LOADING', payload: false });
        }
      }
    },
    [dispatch, pageSize, showToast]
  );

  useEffect(() => {
    cancel();
    const term = query.trim();
    if (term.length < 2) {
      resultsRef.current = [];
      dispatch({ type: 'SEARCH_SET_RESULTS', payload: [] });
      dispatch({ type: 'SEARCH_SET_HAS_MORE', payload: false });
      dispatch({ type: 'SEARCH_SET_PAGE', payload: 0 });
      dispatch({ type: 'SEARCH_SET_LOADING', payload: false });
      return;
    }
    const sequence = sequenceRef.current;
    timerRef.current = window.setTimeout(() => {
      if (sequence === sequenceRef.current) void execute(term);
    }, debounceMs);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [query, debounceMs, cancel, dispatch, execute]);

  const setQuery = useCallback(
    (value: string) => dispatch({ type: 'SEARCH_SET_QUERY', payload: value }),
    [dispatch]
  );
  const searchNow = useCallback(
    (term = query) => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
      return execute(term.trim());
    },
    [execute, query]
  );
  const loadMore = useCallback(() => {
    if (!hasMore || loading) return Promise.resolve();
    return execute(query.trim(), currentPage + 1, true);
  }, [hasMore, loading, execute, query, currentPage]);
  const addToHistory = useCallback(
    (item: { query: string; timestamp: number; resultCount: number }) => {
      dispatch({ type: 'SEARCH_ADD_HISTORY', payload: item });
    },
    [dispatch]
  );
  const removeHistoryItem = useCallback(
    (term: string) => dispatch({ type: 'SEARCH_REMOVE_HISTORY_ITEM', payload: term }),
    [dispatch]
  );
  const clearHistory = useCallback(() => dispatch({ type: 'SEARCH_CLEAR_HISTORY' }), [dispatch]);
  const clearQuery = useCallback(() => {
    cancel();
    setQuery('');
    dispatch({ type: 'SEARCH_RESET_PAGINATION' });
  }, [cancel, setQuery, dispatch]);

  return {
    query,
    setQuery,
    results,
    loading,
    error,
    history,
    currentPage,
    pageSize,
    hasMore,
    maxHistorySize,
    searchNow,
    loadMore,
    cancelSearch: cancel,
    clearQuery,
    addToHistory,
    removeHistoryItem,
    clearHistory,
  };
}
