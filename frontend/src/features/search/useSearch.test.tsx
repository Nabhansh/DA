import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '../../context/AppContext';
import { searchApi } from '../../api/client';
import { SearchFeature } from './Search';

vi.mock('../../api/client', () => {
  return { getErrorMessage: (error: unknown) => String(error), searchApi: { search: vi.fn() } };
});

const result = (segment_id: string) => ({
  segment_id,
  video_id: 'v1',
  video_title: 'Video',
  text: 'text',
  start_seconds: 1,
  end_seconds: 2,
  score: 1,
  youtube_url: '#',
});

describe('search feature concurrency', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(searchApi.search).mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces rapid input and ignores the response for an obsolete query', async () => {
    let resolveOld!: (value: { data: { results: ReturnType<typeof result>[] } }) => void;
    vi.mocked(searchApi.search).mockImplementation((q) =>
      q === 'first'
        ? (new Promise((resolve) => {
            resolveOld = resolve;
          }) as never)
        : (Promise.resolve({ data: { results: [result('new')] } }) as never)
    );
    render(
      <AppProvider>
        <SearchFeature />
      </AppProvider>
    );
    const input = screen.getByPlaceholderText(/search a concept/i);
    fireEvent.change(input, { target: { value: 'fi' } });
    fireEvent.change(input, { target: { value: 'first' } });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    expect(searchApi.search).toHaveBeenCalledTimes(1);
    fireEvent.change(input, { target: { value: 'second' } });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText('Video')).toBeInTheDocument();
    await act(async () => {
      resolveOld({ data: { results: [result('old')] } });
    });
    expect(screen.queryByText('old')).not.toBeInTheDocument();
  });

  it('aborts obsolete work when the search component unmounts', async () => {
    vi.mocked(searchApi.search).mockImplementation(
      (_q, _v, _l, _limit, _offset, options) =>
        new Promise((resolve) => {
          options?.signal?.addEventListener('abort', () => resolve({ data: { results: [] } }));
        }) as never
    );
    const view = render(
      <AppProvider>
        <SearchFeature />
      </AppProvider>
    );
    fireEvent.change(screen.getByPlaceholderText(/search a concept/i), {
      target: { value: 'words' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    const signal = vi.mocked(searchApi.search).mock.calls[0][5]?.signal;
    view.unmount();
    expect(signal?.aborted).toBe(true);
  });
});
