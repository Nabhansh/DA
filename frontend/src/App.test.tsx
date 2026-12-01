import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { server } from './test/server';

beforeEach(() => {
  vi.mocked(window.localStorage.getItem).mockReturnValue(null);
});

describe('application workflows', () => {
  it('navigates between dashboard, transcription and settings and persists the theme', async () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Overview', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'New transcription' }));
    expect(
      screen.getByRole('heading', { name: 'New transcription', level: 1 })
    ).toBeInTheDocument();
    expect(screen.getByLabelText('YOUTUBE VIDEO URL')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(
      await screen.findByRole('heading', { name: 'Application settings', level: 2 })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });

  it('loads a video transcript, edits a segment and runs a search from the UI', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Video library' }));
    const openVideo = await screen.findByRole('button', { name: /Open Test Video 1/ });
    fireEvent.click(openVideo);
    const transcript = await screen.findByRole('textbox', { name: 'Transcript segment 0' });
    expect(transcript).toHaveValue('Hello world');
    fireEvent.change(transcript, { target: { value: 'Edited transcript' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save segment' })[0]!);
    await waitFor(() => expect(screen.getByText(/All changes saved|Saving/)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Search transcripts' }));
    const search = screen.getByRole('searchbox', { name: 'Search transcripts' });
    fireEvent.change(search, { target: { value: 'hello world' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(await screen.findByText('Hello world')).toBeInTheDocument();
  });

  it('submits transcription and saves settings through the API client', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'New transcription' }));
    fireEvent.change(screen.getByLabelText('YOUTUBE VIDEO URL'), {
      target: { value: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Start transcription' }));
    expect(await screen.findByText(/TRANSCRIPTION JOB/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const model = await screen.findByLabelText('DEFAULT WHISPER MODEL');
    fireEvent.change(model, { target: { value: 'tiny' } });
    fireEvent.change(screen.getByLabelText('DEFAULT COMPUTE DEVICE'), {
      target: { value: 'cpu' },
    });
    fireEvent.change(screen.getByLabelText('AUDIO DOWNLOAD DIRECTORY'), {
      target: { value: '/tmp/video-search-audio' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save preferences' }));
    expect(await screen.findByText('Preferences saved.')).toBeInTheDocument();
  });

  it('loads dashboard stats and navigates from the dashboard actions', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Recently added' })).toBeInTheDocument();
    expect(screen.getByText('VIDEOS IN LIBRARY')).toBeInTheDocument();
    expect(screen.getByText('TRANSCRIPTS READY')).toBeInTheDocument();
    expect(screen.getByText('PROCESSING QUEUE')).toBeInTheDocument();
    expect(screen.getAllByText('Test Video 1').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Refresh library' }));
    expect(await screen.findByText('Library refreshed')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Open transcript' })[0]!);
    expect(await screen.findByRole('heading', { name: 'Transcript segments' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to library' }));
    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    fireEvent.click(screen.getByRole('button', { name: /search knowledge base/i }));
    expect(
      screen.getByRole('heading', { name: 'Search transcripts', level: 1 })
    ).toBeInTheDocument();
  });

  it('filters the library, cancels deletion, then removes a confirmed video', async () => {
    const videos = [
      {
        id: 'complete',
        youtube_id: 'complete123',
        title: 'Complete Video',
        channel: 'Channel',
        status: 'completed',
        segment_count: 1,
      },
      {
        id: 'failed',
        youtube_id: 'failed123',
        title: 'Failed Video',
        channel: 'Channel',
        status: 'failed',
        segment_count: 0,
      },
    ];
    let remaining = [...videos];
    let deleteCalls = 0;
    server.use(
      http.get('*/api/videos/', () => HttpResponse.json(remaining)),
      http.delete('*/api/videos/:id', ({ params }) => {
        deleteCalls += 1;
        remaining = remaining.filter((video) => video.id !== params.id);
        return HttpResponse.json({ deleted: true });
      })
    );
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Video library' }));
    expect(await screen.findByText('Complete Video')).toBeInTheDocument();
    expect(screen.getByText('Failed Video')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /failed 1/i }));
    expect(screen.queryByText('Complete Video')).not.toBeInTheDocument();
    expect(screen.getByText('Failed Video')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /all videos 2/i }));

    const failedCard = screen.getByText('Failed Video').closest('article');
    fireEvent.click(failedCard!.querySelector('[title="Delete video"]')!);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deleteCalls).toBe(0);

    fireEvent.click(failedCard!.querySelector('[title="Delete video"]')!);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Complete Video')).toBeInTheDocument();
    expect(screen.queryByText('Failed Video')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /failed 0/i }));
    expect(await screen.findByText('No videos in this view')).toBeInTheDocument();
    expect(deleteCalls).toBe(1);
  });

  it('shows search history and supports removing one item or clearing all history', async () => {
    vi.mocked(window.localStorage.getItem).mockImplementation((key) =>
      key === 'searchHistory'
        ? JSON.stringify([
            { query: 'hello world', timestamp: 1000, resultCount: 1 },
            { query: 'another search', timestamp: 2000, resultCount: 2 },
          ])
        : null
    );
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Search transcripts' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Show recent searches' }));
    expect(
      await screen.findByRole('button', { name: /hello world.*1 result/i })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove "hello world" from history' }));
    expect(screen.queryByText('hello world')).not.toBeInTheDocument();
    expect(screen.getByText('another search')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Clear all history' }));
    expect(screen.queryByRole('button', { name: 'Hide recent searches' })).not.toBeInTheDocument();
  });

  it('reports settings load and save failures in the interface', async () => {
    server.use(
      http.get('*/api/settings/', () =>
        HttpResponse.json({ detail: 'Settings unavailable' }, { status: 503 })
      ),
      http.put('*/api/settings/', () =>
        HttpResponse.json({ detail: 'Save rejected' }, { status: 400 })
      )
    );
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(await screen.findByText('Settings unavailable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save preferences' }));
    expect(await screen.findByText('Save rejected')).toBeInTheDocument();
  });

  it('edits, saves and exports transcript formats from the editor', async () => {
    const createObjectURL = vi.fn(() => 'blob:transcript');
    const revokeObjectURL = vi.fn();
    const createDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const revokeDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    try {
      render(<App />);
      fireEvent.click(screen.getByRole('button', { name: 'Video library' }));
      fireEvent.click(await screen.findByRole('button', { name: /Open Test Video 1/ }));
      const segment = await screen.findByRole('textbox', { name: 'Transcript segment 0' });
      fireEvent.change(segment, { target: { value: 'Exportable transcript edit' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save All' }));
      expect(await screen.findByText('Transcript segment saved.')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'TXT' }));
      expect(await screen.findByText('Exported as TXT')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'CSV' }));
      expect(await screen.findByText('Exported as CSV')).toBeInTheDocument();
      expect(createObjectURL).toHaveBeenCalledTimes(2);
      expect(anchorClick).toHaveBeenCalledTimes(2);
    } finally {
      anchorClick.mockRestore();
      if (createDescriptor) Object.defineProperty(URL, 'createObjectURL', createDescriptor);
      else Reflect.deleteProperty(URL, 'createObjectURL');
      if (revokeDescriptor) Object.defineProperty(URL, 'revokeObjectURL', revokeDescriptor);
      else Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });
});
