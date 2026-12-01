import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSearch } from './useSearch';
import { server } from '../test/server';

describe('useSearch', () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.mocked(window.localStorage.getItem).mockReturnValue(null);
    vi.mocked(window.localStorage.removeItem).mockClear();
    vi.mocked(window.localStorage.setItem).mockClear();
  });

  it('loads history safely, de-duplicates queries and clears persisted entries', async () => {
    vi.mocked(window.localStorage.getItem).mockReturnValue(
      JSON.stringify([{ query: 'old', timestamp: 1, resultCount: 3 }])
    );
    const { result } = renderHook(() => useSearch({ maxHistorySize: 2 }));
    await waitFor(() => expect(result.current.history).toHaveLength(1));
    act(() => {
      result.current.addToHistory({ query: 'new', timestamp: 2, resultCount: 1 });
      result.current.addToHistory({ query: 'old', timestamp: 3, resultCount: 5 });
    });
    expect(result.current.history.map((item) => item.query)).toEqual(['old', 'new']);
    act(() => result.current.clearHistory());
    expect(result.current.history).toEqual([]);
    expect(window.localStorage.removeItem).toHaveBeenCalledWith('searchHistory');
  });

  it('debounces a filtered search, calls lifecycle callbacks and handles API errors', async () => {
    const onSearchStart = vi.fn();
    const onSearchSuccess = vi.fn();
    const onSearchError = vi.fn();
    const { result } = renderHook(() =>
      useSearch({
        debounceMs: 10,
        videoId: 'video-1',
        language: 'en',
        limit: 7,
        onSearchStart,
        onSearchSuccess,
        onSearchError,
      })
    );
    act(() => result.current.setQuery('climate'));
    await waitFor(() => expect(result.current.results).toHaveLength(1));
    expect(onSearchStart).toHaveBeenCalledOnce();
    expect(onSearchSuccess).toHaveBeenCalledOnce();

    server.use(
      http.get('*/api/search/', () =>
        HttpResponse.json({ detail: 'Search unavailable' }, { status: 503 })
      )
    );
    act(() => result.current.setQuery('failure case'));
    await waitFor(() => expect(result.current.error?.message).toContain('Request failed'));
    expect(onSearchError).toHaveBeenCalledOnce();
  });

  it('cancels pending debounce and does not issue a query shorter than the minimum', async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useSearch({ debounceMs: 50, minQueryLength: 3 }));
    act(() => result.current.setQuery('ab'));
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(result.current.results).toEqual([]);
    act(() => result.current.setQuery('search'));
    act(() => result.current.cancelSearch());
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(result.current.loading).toBe(false);
  });
});
