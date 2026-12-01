import { http, HttpResponse } from 'msw';

// Mock video data
const mockVideos = [
  {
    id: 'video-1',
    youtube_id: 'dQw4w9WgXcQ',
    title: 'Test Video 1',
    channel: 'Test Channel',
    thumbnail_url: 'https://img.youtube.com/vi/dQw4w9WgXcQ/default.jpg',
    duration_seconds: 300,
    language: 'en',
    status: 'completed',
    model_used: 'base',
    created_at: new Date().toISOString(),
    completed_at: new Date().toISOString(),
    segment_count: 5,
  },
  {
    id: 'video-2',
    youtube_id: 'abc123def45',
    title: 'Test Video 2',
    channel: 'Another Channel',
    thumbnail_url: 'https://img.youtube.com/vi/abc123def45/default.jpg',
    duration_seconds: 600,
    language: 'en',
    status: 'completed',
    model_used: 'small',
    created_at: new Date().toISOString(),
    completed_at: new Date().toISOString(),
    segment_count: 10,
  },
];

// Mock segments
const mockSegments = [
  {
    id: 'seg-1',
    segment_index: 0,
    start_seconds: 0,
    end_seconds: 10,
    text: 'Hello world',
    edited_text: null,
    confidence: 0.95,
  },
  {
    id: 'seg-2',
    segment_index: 1,
    start_seconds: 10,
    end_seconds: 20,
    text: 'This is a test',
    edited_text: null,
    confidence: 0.9,
  },
];

// Mock search results
const mockSearchResults = [
  {
    segment_id: 'seg-1',
    video_id: 'video-1',
    video_title: 'Test Video 1',
    youtube_id: 'dQw4w9WgXcQ',
    thumbnail: 'https://img.youtube.com/vi/dQw4w9WgXcQ/default.jpg',
    text: 'Hello world',
    start_seconds: 0,
    end_seconds: 10,
    score: 0.95,
    youtube_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=0s',
  },
];

// Mock settings
const mockSettings = {
  model: 'base',
  device: 'auto',
  download_dir: '/home/user/Downloads',
  semantic_search_enabled: 'true',
};

export const handlers = [
  // Videos
  http.get('*/api/videos/', () => {
    return HttpResponse.json(mockVideos);
  }),

  http.get('*/api/videos/:id', ({ params }) => {
    const video = mockVideos.find((v) => v.id === params.id);
    if (!video) {
      return HttpResponse.json({ detail: 'Video not found' }, { status: 404 });
    }
    return HttpResponse.json(video);
  }),

  http.get('*/api/videos/:id/segments', ({ params }) => {
    const video = mockVideos.find((v) => v.id === params.id);
    if (!video) {
      return HttpResponse.json({ detail: 'Video not found' }, { status: 404 });
    }
    return HttpResponse.json(mockSegments);
  }),

  http.patch('*/api/videos/segments/:id', async ({ params, request }) => {
    const body = (await request.json()) as { text: string };
    const segment = mockSegments.find((s) => s.id === params.id);
    if (!segment) {
      return HttpResponse.json({ detail: 'Transcript segment not found' }, { status: 404 });
    }
    return HttpResponse.json({ id: params.id, text: body.text });
  }),

  http.delete('*/api/videos/:id', ({ params }) => {
    const video = mockVideos.find((v) => v.id === params.id);
    if (!video) {
      return HttpResponse.json({ detail: 'Video not found' }, { status: 404 });
    }
    return HttpResponse.json({ deleted: true, video_id: params.id });
  }),

  // Transcription
  http.post('*/api/transcription/start', async ({ request }) => {
    const body = (await request.json()) as { url: string };
    if (!body.url || (!body.url.includes('youtube.com') && !body.url.includes('youtu.be'))) {
      return HttpResponse.json({ detail: 'Invalid YouTube URL' }, { status: 400 });
    }
    return HttpResponse.json({
      job_id: 'job-1',
      video_id: 'video-1',
      status: 'pending',
    });
  }),

  http.get('*/api/transcription/job/:id', ({ params }) => {
    return HttpResponse.json({
      id: params.id,
      video_id: 'video-1',
      status: 'completed',
      progress: 1.0,
      current_step: 'Completed: 5 transcript segments indexed',
      error_message: null,
      retry_count: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }),

  http.post('*/api/transcription/job/:id/cancel', () => {
    return HttpResponse.json({ cancelled: true });
  }),

  http.post('*/api/transcription/job/:id/retry', () => {
    return HttpResponse.json({ retrying: true });
  }),

  // Search
  http.get('*/api/search/', ({ request }) => {
    const url = new URL(request.url);
    const q = url.searchParams.get('q');
    if (!q || q.length < 2) {
      return HttpResponse.json({ query: q, results: [], count: 0 });
    }
    return HttpResponse.json({
      query: q,
      results: mockSearchResults,
      count: mockSearchResults.length,
    });
  }),

  // Export
  http.get('*/api/export/:id/txt', () => {
    return HttpResponse.text(
      '# Test Video 1\n# Channel: Test Channel\n\n[00:00:00 --> 00:00:10]\nHello world\n\n'
    );
  }),

  http.get('*/api/export/:id/csv', () => {
    return HttpResponse.text(
      'index,start,end,start_seconds,end_seconds,text\n0,00:00:00,00:00:10,0,10,Hello world\n'
    );
  }),

  // Settings
  http.get('*/api/settings/', () => {
    return HttpResponse.json(mockSettings);
  }),

  http.put('*/api/settings/', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({ ...mockSettings, ...body });
  }),

  http.get('*/api/settings/database/stats', () => {
    return HttpResponse.json({
      page_count: 100,
      page_size: 4096,
      size_bytes: 409600,
      videos_count: 2,
      transcript_segments_count: 15,
      processing_jobs_count: 0,
      app_settings_count: 4,
      segment_embeddings_count: 15,
      fts_segments_count: 15,
      journal_mode: 'wal',
    });
  }),

  http.get('*/api/settings/database/integrity', () => {
    return HttpResponse.json({ healthy: true, issues: [] });
  }),

  http.post('*/api/settings/database/vacuum', () => {
    return HttpResponse.json({ status: 'ok', message: 'Database vacuum completed' });
  }),

  http.post('*/api/settings/database/restore', () => {
    return HttpResponse.json({ status: 'ok', message: 'Database restored successfully.' });
  }),

  http.get('*/api/health', () => {
    return HttpResponse.json({ status: 'ok' });
  }),

  http.get('*/api/health/detailed', () => {
    return HttpResponse.json({
      status: 'healthy',
      checks: {
        database: { status: 'healthy', issues: [] },
        ffmpeg: { status: 'available', ffmpeg: 'available', ffprobe: 'available' },
        disk_space: { status: 'ok', free_gb: 50 },
        memory: { available_gb: 8, percent_used: 50 },
      },
    });
  }),
];
