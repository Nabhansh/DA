// Search hook with debouncing, race condition protection, and history

import { useCallback, useEffect, useRef, useState } from 'react';
import { searchApi } from '../api/client';
import type { SearchResult, SearchHistoryItem } from '../context/types';

export interface UseSearchOptions {
  /** Minimum query length to trigger search */
  minQueryLength?: number;
  /** Debounce delay in ms */
  debounceMs?: number;
  /** Maximum history items to keep */
  maxHistorySize?: number;
  /** Optional video ID to filter search */
  videoId?: string;
  /** Optional language to filter search */
  language?: string;
  /** Results limit */
  limit?: number;
  /** Callback when search starts */
  onSearchStart?: () => void;
  /** Callback when search succeeds */
  onSearchSuccess?: (results: SearchResult[]) => void;
  /** Callback when search fails */
  onSearchError?: (error: Error) => void;
}

export interface UseSearchReturn {
  /** Current search query */
  query: string;
  /** Set search query */
  setQuery: (query: string) => void;
  /** Current search results */
  results: SearchResult[];
  /** Whether search is in progress */
  loading: boolean;
  /** Search error if any */
  error: Error | null;
  /** Search history */
  history: SearchHistoryItem[];
  /** Add item to history */
  addToHistory: (item: SearchHistoryItem) => void;
  /** Clear search history */
  clearHistory: () => void;
  /** Execute search immediately (bypass debounce) */
  searchNow: () => Promise<void>;
  /** Cancel any pending search */
  cancelSearch: () => void;
}

export function useSearch({
  minQueryLength = 2,
  debounceMs = 350,
  maxHistorySize = 50,
  videoId,
  language,
  limit = 20,
  onSearchStart,
  onSearchSuccess,
  onSearchError,
}: UseSearchOptions = {}): UseSearchReturn {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [history, setHistory] = useState<SearchHistoryItem[]>([]);

  const debounceTimerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const searchSequenceRef = useRef(0);
  const isMountedRef = useRef(true);

  // Load history from localStorage on mount
  useEffect(() => {
    isMountedRef.current = true;
    const savedHistory = localStorage.getItem('searchHistory');
    if (savedHistory) {
      try {
        const parsed = JSON.parse(savedHistory);
        if (Array.isArray(parsed)) {
          // Use timeout to avoid synchronous setState in effect
          const timer = setTimeout(() => {
            setHistory(parsed.slice(0, maxHistorySize));
          }, 0);
          return () => clearTimeout(timer);
        }
      } catch {
        // Ignore parse errors
      }
    }

    return () => {
      isMountedRef.current = false;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [maxHistorySize]);

  // Save history to localStorage
  useEffect(() => {
    if (history.length > 0) {
      localStorage.setItem('searchHistory', JSON.stringify(history));
    }
  }, [history]);

  const executeSearch = useCallback(
    async (searchQuery: string, signal: AbortSignal) => {
      if (searchQuery.trim().length < minQueryLength) {
        if (isMountedRef.current) {
          setResults([]);
          setLoading(false);
        }
        return;
      }

      if (!isMountedRef.current) return;

      setLoading(true);
      setError(null);
      onSearchStart?.();

      try {
        const response = await searchApi.search(searchQuery, videoId, language, limit, 0, {
          signal,
        });

        // Check if this request is still the latest
        if (!isMountedRef.current || signal.aborted) return;

        const searchResults = response.data.results || [];
        setResults(searchResults);
        onSearchSuccess?.(searchResults);
      } catch (err) {
        if (!isMountedRef.current || signal.aborted) return;

        // Ignore abort errors
        if (err instanceof DOMException && err.name === 'AbortError') return;

        const searchError = err instanceof Error ? err : new Error(String(err));
        setError(searchError);
        onSearchError?.(searchError);
      } finally {
        if (isMountedRef.current && !signal.aborted) {
          setLoading(false);
        }
      }
    },
    [minQueryLength, videoId, language, limit, onSearchStart, onSearchSuccess, onSearchError]
  );

  // Debounced search effect
  useEffect(() => {
    const currentQuery = query.trim();

    // Clear previous timer
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }

    // Abort previous request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // Create new abort controller for this search
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const sequenceId = ++searchSequenceRef.current;

    if (currentQuery.length < minQueryLength) {
      // Use timeout to avoid synchronous setState in effect
      const timer = setTimeout(() => {
        setResults([]);
        setLoading(false);
      }, 0);
      return () => clearTimeout(timer);
    }

    debounceTimerRef.current = window.setTimeout(() => {
      // Verify this is still the latest search
      if (sequenceId !== searchSequenceRef.current) return;
      executeSearch(currentQuery, controller.signal);
    }, debounceMs);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [query, debounceMs, minQueryLength, executeSearch]);

  const setQueryAndSearch = useCallback((newQuery: string) => {
    setQuery(newQuery);
  }, []);

  const searchNow = useCallback(async () => {
    const currentQuery = query.trim();

    // Abort previous request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // Clear debounce timer
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    ++searchSequenceRef.current;

    if (currentQuery.length >= minQueryLength) {
      await executeSearch(currentQuery, controller.signal);
    }
  }, [query, minQueryLength, executeSearch]);

  const cancelSearch = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setLoading(false);
  }, []);

  const addToHistory = useCallback(
    (item: SearchHistoryItem) => {
      setHistory((prev) =>
        [item, ...prev.filter((h) => h.query !== item.query)].slice(0, maxHistorySize)
      );
    },
    [maxHistorySize]
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
    localStorage.removeItem('searchHistory');
  }, []);

  return {
    query,
    setQuery: setQueryAndSearch,
    results,
    loading,
    error,
    history,
    addToHistory,
    clearHistory,
    searchNow,
    cancelSearch,
  };
}
