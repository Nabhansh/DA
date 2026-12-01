import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '../../context/AppContext';
import { server } from '../../test/server';
import { SearchFeature } from './Search';

function renderSearch() {
  return render(
    <AppProvider>
      <SearchFeature />
    </AppProvider>
  );
}

describe('SearchFeature', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('requires two characters and clears the query on Escape', () => {
    renderSearch();
    const input = screen.getByRole('searchbox', { name: 'Search transcripts' });

    fireEvent.change(input, { target: { value: 'x' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(
      screen.getByText('Enter at least two characters to search your transcripts.')
    ).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input).toHaveValue('');
  });

  it('announces search errors and retries the current query', async () => {
    let requests = 0;
    server.use(
      http.get('*/api/search/', () => {
        requests += 1;
        return HttpResponse.json({ detail: 'Search unavailable' }, { status: 503 });
      })
    );
    renderSearch();
    const input = screen.getByRole('searchbox', { name: 'Search transcripts' });
    fireEvent.change(input, { target: { value: 'climate change' } });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Retry');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(requests).toBeGreaterThanOrEqual(2));
    expect(input).toHaveValue('climate change');
  });

  it('loads another page without dropping or duplicating existing results', async () => {
    vi.stubGlobal(
      'IntersectionObserver',
      vi.fn(function () {
        return { observe: vi.fn(), disconnect: vi.fn(), unobserve: vi.fn(), takeRecords: vi.fn() };
      })
    );
    const offsets: string[] = [];
    server.use(
      http.get('*/api/search/', ({ request }) => {
        const url = new URL(request.url);
        const offset = url.searchParams.get('offset') || '0';
        offsets.push(offset);
        const results =
          offset === '0'
            ? Array.from({ length: 20 }, (_, index) => ({
                segment_id: `segment-${index}`,
                video_title: 'Video',
                text: `Passage ${index}`,
                start_seconds: index,
                end_seconds: index + 1,
                score: 1,
                youtube_url: 'https://youtube.test/video',
              }))
            : [
                {
                  segment_id: 'segment-0',
                  video_title: 'Video',
                  text: 'Passage 0',
                  start_seconds: 0,
                  end_seconds: 1,
                  score: 1,
                  youtube_url: 'https://youtube.test/video',
                },
                {
                  segment_id: 'segment-next',
                  video_title: 'Video',
                  text: 'Next page passage',
                  start_seconds: 20,
                  end_seconds: 21,
                  score: 1,
                  youtube_url: 'https://youtube.test/video',
                },
              ];
        return HttpResponse.json({ query: 'pagination', results, count: results.length });
      })
    );
    renderSearch();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search transcripts' }), {
      target: { value: 'pagination' },
    });

    expect(await screen.findByText('Passage 0')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Load more results' }));

    expect(await screen.findByText('Next page passage')).toBeInTheDocument();
    expect(screen.getAllByText('Passage 0')).toHaveLength(1);
    expect(offsets).toEqual(['0', '20']);
  });
});
