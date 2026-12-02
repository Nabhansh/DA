import axios from 'axios';

const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://127.0.0.1:8001/api' : '/api'),
  timeout: 300_000,
  withCredentials: true,
});

export const videoApi = {
  list: () => api.get('/videos/'),
  get: (id: string) => api.get(`/videos/${encodeURIComponent(id)}`),
  delete: (id: string) => api.delete(`/videos/${encodeURIComponent(id)}`),
  segments: (id: string) => api.get(`/videos/${encodeURIComponent(id)}/segments`),
  updateSegment: (id: string, text: string, version?: number) =>
    api.patch(`/videos/segments/${encodeURIComponent(id)}`, { text, version }),
  exportTranscriptTxt: (videoId: string) =>
    api.get(`/export/${encodeURIComponent(videoId)}/txt`, { responseType: 'blob' }),
  exportTranscriptCsv: (videoId: string) =>
    api.get(`/export/${encodeURIComponent(videoId)}/csv`, { responseType: 'blob' }),
};

export const transcriptionApi = {
  start: (url: string, model: string, device: string) =>
    api.post('/transcription/start', { url, model, device }),
  jobStatus: (jobId: string) => api.get(`/transcription/job/${encodeURIComponent(jobId)}`),
  cancel: (jobId: string) => api.post(`/transcription/job/${encodeURIComponent(jobId)}/cancel`),
  retry: (jobId: string) => api.post(`/transcription/job/${encodeURIComponent(jobId)}/retry`),
};

export const searchApi = {
  search: (
    q: string,
    videoId?: string,
    language?: string,
    limit = 20,
    offset = 0,
    options?: { signal?: AbortSignal }
  ) =>
    api.get('/search/', {
      params: { q, video_id: videoId, language, limit, offset },
      signal: options?.signal,
    }),
};

export const settingsApi = {
  get: () => api.get('/settings/'),
  update: (settings: { model: string; device: string; download_dir: string }) =>
    api.put('/settings/', settings),
  restoreBackup: (backupFile: File) => {
    const form = new FormData();
    form.append('backup_file', backupFile);
    return api.post('/settings/database/restore', form);
  },
};

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (detail && typeof detail === 'object' && 'message' in detail) return String(detail.message);
    return error.message || 'The API request failed.';
  }
  return error instanceof Error ? error.message : 'An unexpected error occurred.';
}
