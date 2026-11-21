import axios from 'axios'

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api',
    timeout: 300_000,
})

export const videoApi = {
    list: () => api.get('/videos'),
    get: (id: string) => api.get(`/videos/${id}`),
    delete: (id: string) => api.delete(`/videos/${id}`),
    segments: (id: string) => api.get(`/videos/${id}/segments`),
    updateSegment: (segId: string, text: string) =>
        api.patch(`/videos/segments/${segId}`, { text }),
}

export const transcriptionApi = {
    start: (url: string, model?: string, device?: string) =>
        api.post('/transcription/start', { url, model, device }),
    jobStatus: (jobId: string) => api.get(`/transcription/job/${jobId}`),
    cancel: (jobId: string) => api.post(`/transcription/job/${jobId}/cancel`),
    retry: (jobId: string) => api.post(`/transcription/job/${jobId}/retry`),
}

export const searchApi = {
    search: (q: string, videoId?: string, language?: string, limit?: number) =>
        api.get('/search', { params: { q, video_id: videoId, language, limit } }),
}

export const exportApi = {
    txt: (videoId: string) => `${api.defaults.baseURL}/export/${videoId}/txt`,
    csv: (videoId: string) => `${api.defaults.baseURL}/export/${videoId}/csv`,
}