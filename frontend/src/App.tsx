import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, ArrowDownToLine, ArrowLeft, AudioLines, BookOpenText, Check,
  ChevronRight, CircleHelp, Clock3, FileSearch, Film, FolderOpen, HardDrive,
  LoaderCircle, Plus, RefreshCw, Search, Settings2, Trash2, Upload,
  WandSparkles, X,
} from 'lucide-react'
import {
  exportApi, getErrorMessage, searchApi, settingsApi, transcriptionApi, videoApi,
} from './api/client'

type Page = 'dashboard' | 'new' | 'library' | 'search' | 'settings' | 'transcript'
type VideoStatus = 'pending' | 'downloading' | 'processing' | 'transcribing' | 'indexing' | 'completed' | 'failed' | 'cancelled'

interface Video {
  id: string
  youtube_id: string
  title: string
  channel?: string | null
  thumbnail_url?: string | null
  duration_seconds?: number | null
  language?: string | null
  status: VideoStatus | string
  model_used?: string
  created_at?: string
  completed_at?: string | null
  segment_count: number
}

interface Segment {
  id: string
  segment_index: number
  start_seconds: number
  end_seconds: number
  text: string
  edited_text?: string | null
  confidence?: number | null
  draft: string
}

interface Job {
  id: string
  video_id: string
  status: VideoStatus | string
  progress: number
  current_step?: string | null
  error_message?: string | null
  retry_count?: number
}

interface SearchResult {
  segment_id: string
  video_id: string
  video_title: string
  text: string
  start_seconds: number
  end_seconds: number
  score: number
  youtube_url: string
  thumbnail?: string | null
}

interface AppSettings {
  model: string
  device: string
  download_dir: string
}

const DEFAULT_SETTINGS: AppSettings = { model: 'base', device: 'auto', download_dir: '' }
const MODELS = [
  { value: 'tiny', label: 'Tiny', detail: 'Fastest' },
  { value: 'base', label: 'Base', detail: 'Balanced' },
  { value: 'small', label: 'Small', detail: 'More accurate' },
  { value: 'medium', label: 'Medium', detail: 'High accuracy' },
  { value: 'large-v3', label: 'Large v3', detail: 'Best accuracy' },
]

function formatTime(value = 0): string {
  const seconds = Math.max(0, Math.floor(value))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainder = seconds % 60
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${minutes}:${String(remainder).padStart(2, '0')}`
}

function readableStatus(value: string): string {
  return (value || 'unknown').replace(/_/g, ' ')
}

function errorText(error: unknown): string {
  return getErrorMessage(error)
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function NavItem({ active, icon, label, onClick }: { active: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  return <button className={`nav-item ${active ? 'active' : ''}`} onClick={onClick}>{icon}<span>{label}</span>{active && <ChevronRight size={15} className="nav-chevron" />}</button>
}

function StatusPill({ status }: { status: string }) {
  return <span className={`status-pill status-${status}`}>{readableStatus(status)}</span>
}

function StatCard({ label, value, icon, accent }: { label: string; value: number; icon: ReactNode; accent: string }) {
  return <div className="stat-card"><div className={`stat-icon ${accent}`}>{icon}</div><div><div className="stat-value">{value}</div><div className="stat-label">{label}</div></div></div>
}

function EmptyState({ icon, title, body, action, onAction }: { icon: ReactNode; title: string; body: string; action?: string; onAction?: () => void }) {
  return <div className="empty-state"><div className="empty-icon">{icon}</div><h3>{title}</h3><p>{body}</p>{action && onAction && <button className="button button-primary" onClick={onAction}><Plus size={16} />{action}</button>}</div>
}

function VideoCard({ video, onOpen, onDelete }: { video: Video; onOpen: (video: Video) => void; onDelete: (video: Video) => void }) {
  return <article className="video-card">
    <button className="video-thumbnail" onClick={() => onOpen(video)} aria-label={`Open ${video.title}`}>
      {video.thumbnail_url ? <img src={video.thumbnail_url} alt="" loading="lazy" /> : <div className="thumbnail-fallback"><Film size={28} /></div>}
      <StatusPill status={video.status} />
      {video.duration_seconds ? <span className="duration-tag">{formatTime(video.duration_seconds)}</span> : null}
    </button>
    <div className="video-card-body">
      <button className="video-title" onClick={() => onOpen(video)}>{video.title}</button>
      <div className="video-channel">{video.channel || 'Unknown channel'}</div>
      <div className="video-card-meta"><span>{video.segment_count || 0} segments</span><span>{video.language || 'Language pending'}</span></div>
      <div className="video-card-actions"><button className="button button-subtle" onClick={() => onOpen(video)}>Open transcript</button><button className="icon-button danger" title="Delete video" onClick={() => onDelete(video)}><Trash2 size={15} /></button></div>
    </div>
  </article>
}

export default function App() {
  const [page, setPage] = useState<Page>('dashboard')
  const [videos, setVideos] = useState<Video[]>([])
  const [selectedVideo, setSelectedVideo] = useState<Video | null>(null)
  const [segments, setSegments] = useState<Segment[]>([])
  const [url, setUrl] = useState('')
  const [model, setModel] = useState('base')
  const [device, setDevice] = useState('auto')
  const [job, setJob] = useState<Job | null>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(false)
  const [pageError, setPageError] = useState('')
  const [notice, setNotice] = useState('')
  const [apiOnline, setApiOnline] = useState(false)
  const [savingSegment, setSavingSegment] = useState<string | null>(null)
  const [filter, setFilter] = useState('all')
  const pollTimer = useRef<number | null>(null)
  const searchSequence = useRef(0)

  const setFailure = (error: unknown) => setPageError(errorText(error))
  const clearMessages = () => { setPageError(''); setNotice('') }

  const loadVideos = useCallback(async (quiet = false) => {
    try {
      const response = await videoApi.list()
      setVideos(response.data)
      setApiOnline(true)
      if (!quiet) setPageError('')
    } catch (error) {
      setApiOnline(false)
      if (!quiet) setFailure(error)
    }
  }, [])

  useEffect(() => {
    void loadVideos()
    const interval = window.setInterval(() => void loadVideos(true), 15000)
    void settingsApi.get().then(response => {
      const loaded = { ...DEFAULT_SETTINGS, ...response.data } as AppSettings
      setSettings(loaded)
      setModel(loaded.model || 'base')
      setDevice(loaded.device || 'auto')
    }).catch(() => undefined)
    return () => {
      window.clearInterval(interval)
      if (pollTimer.current !== null) window.clearInterval(pollTimer.current)
    }
  }, [loadVideos])

  useEffect(() => {
    if (page !== 'search') return
    const current = ++searchSequence.current
    const timer = window.setTimeout(async () => {
      const term = query.trim()
      if (term.length < 2) { setResults([]); setLoading(false); return }
      setLoading(true)
      try {
        const response = await searchApi.search(term)
        if (current === searchSequence.current) setResults(response.data.results || [])
      } catch (error) {
        if (current === searchSequence.current) setFailure(error)
      } finally {
        if (current === searchSequence.current) setLoading(false)
      }
    }, 350)
    return () => window.clearTimeout(timer)
  }, [query, page])

  const openTranscript = async (video: Video) => {
    clearMessages()
    setSelectedVideo(video)
    setPage('transcript')
    setLoading(true)
    try {
      const response = await videoApi.segments(video.id)
      setSegments(response.data.map((item: Omit<Segment, 'draft'>) => ({ ...item, draft: item.edited_text || item.text })))
    } catch (error) {
      setFailure(error)
    } finally {
      setLoading(false)
    }
  }

  const watchJob = (jobId: string) => {
    if (pollTimer.current !== null) window.clearInterval(pollTimer.current)
    pollTimer.current = window.setInterval(async () => {
      try {
        const result = await transcriptionApi.jobStatus(jobId)
        const nextJob = result.data as Job
        setJob(nextJob)
        if (['completed', 'failed', 'cancelled'].includes(nextJob.status)) {
          if (pollTimer.current !== null) window.clearInterval(pollTimer.current)
          pollTimer.current = null
          await loadVideos(true)
          if (nextJob.status === 'completed') setNotice('Transcription completed. Your transcript is ready in the library.')
          if (nextJob.status === 'failed') setPageError(nextJob.error_message || 'Transcription failed.')
          if (nextJob.status === 'cancelled') setNotice('Transcription was cancelled.')
        }
      } catch (error) {
        if (pollTimer.current !== null) window.clearInterval(pollTimer.current)
        pollTimer.current = null
        setFailure(error)
      }
    }, 1800)
  }

  const startTranscription = async () => {
    if (!url.trim()) return
    clearMessages()
    setLoading(true)
    setJob(null)
    try {
      const response = await transcriptionApi.start(url.trim(), model, device)
      const newJob: Job = {
        id: response.data.job_id,
        video_id: response.data.video_id,
        status: 'pending',
        progress: 0,
        current_step: 'Queued for processing',
      }
      setJob(newJob)
      setNotice('Transcription queued. The first model download may take several minutes.')
      watchJob(newJob.id)
    } catch (error) {
      setFailure(error)
    } finally {
      setLoading(false)
    }
  }

  const cancelJob = async () => {
    if (!job) return
    try {
      await transcriptionApi.cancel(job.id)
      setNotice('Cancellation requested. The worker will stop at the next safe checkpoint.')
    } catch (error) { setFailure(error) }
  }

  const retryJob = async () => {
    if (!job) return
    try {
      await transcriptionApi.retry(job.id)
      setPageError('')
      setNotice('Retry started.')
      setJob({ ...job, status: 'pending', progress: 0, error_message: null })
      watchJob(job.id)
    } catch (error) { setFailure(error) }
  }

  const deleteVideo = async (video: Video) => {
    if (!window.confirm(`Delete “${video.title}” and its transcript? This cannot be undone.`)) return
    try {
      await videoApi.delete(video.id)
      if (selectedVideo?.id === video.id) {
        setSelectedVideo(null)
        setSegments([])
        setPage('library')
      }
      await loadVideos(true)
      setNotice('Video and transcript deleted.')
    } catch (error) { setFailure(error) }
  }

  const saveSegment = async (segment: Segment) => {
    setSavingSegment(segment.id)
    try {
      await videoApi.updateSegment(segment.id, segment.draft)
      setSegments(current => current.map(item => item.id === segment.id ? { ...item, text: segment.draft, edited_text: segment.draft } : item))
      setNotice('Transcript segment saved.')
    } catch (error) { setFailure(error) }
    finally { setSavingSegment(null) }
  }

  const loadSettings = async () => {
    try {
      const response = await settingsApi.get()
      const loaded = { ...DEFAULT_SETTINGS, ...response.data } as AppSettings
      setSettings(loaded)
      setModel(loaded.model || 'base')
      setDevice(loaded.device || 'auto')
    } catch (error) { setFailure(error) }
  }

  const saveSettings = async () => {
    try {
      const response = await settingsApi.update(settings)
      const saved = { ...DEFAULT_SETTINGS, ...response.data } as AppSettings
      setSettings(saved)
      setModel(saved.model)
      setDevice(saved.device)
      setNotice('Preferences saved.')
    } catch (error) { setFailure(error) }
  }

  const navigate = (next: Page) => {
    clearMessages()
    setPage(next)
    if (next === 'library' || next === 'dashboard') void loadVideos(true)
    if (next === 'settings') void loadSettings()
  }

  const exportTranscript = async (kind: 'txt' | 'csv') => {
    if (!selectedVideo) return
    try {
      const response = kind === 'txt' ? await exportApi.txt(selectedVideo.id) : await exportApi.csv(selectedVideo.id)
      saveBlob(response.data, `${selectedVideo.youtube_id}.${kind}`)
    } catch (error) { setFailure(error) }
  }

  const visibleVideos = useMemo(() => filter === 'all' ? videos : videos.filter(video => video.status === filter), [filter, videos])
  const completedCount = videos.filter(video => video.status === 'completed').length
  const workingCount = videos.filter(video => ['pending', 'downloading', 'processing', 'transcribing', 'indexing'].includes(video.status)).length
  const canCancel = job && !['completed', 'failed', 'cancelled'].includes(job.status)

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-icon"><AudioLines size={21} /></div><div><div className="brand-name">Video Search</div><div className="brand-subtitle">STUDIO / LOCAL</div></div></div>
      <div className="nav-section-label">WORKSPACE</div>
      <nav className="nav-list">
        <NavItem active={page === 'dashboard'} icon={<Activity size={17} />} label="Overview" onClick={() => navigate('dashboard')} />
        <NavItem active={page === 'new'} icon={<Upload size={17} />} label="New transcription" onClick={() => navigate('new')} />
        <NavItem active={page === 'library' || page === 'transcript'} icon={<FolderOpen size={17} />} label="Video library" onClick={() => navigate('library')} />
        <NavItem active={page === 'search'} icon={<FileSearch size={17} />} label="Search transcripts" onClick={() => navigate('search')} />
      </nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-bottom">
        <NavItem active={page === 'settings'} icon={<Settings2 size={17} />} label="Settings" onClick={() => navigate('settings')} />
        <div className="local-status"><span className={`health-dot ${apiOnline ? 'online' : 'offline'}`} /><div><strong>{apiOnline ? 'Backend connected' : 'Backend unavailable'}</strong><small>Local API · 127.0.0.1:8001</small></div></div>
        <div className="privacy-caption"><HardDrive size={13} /> Your transcripts stay on this machine.</div>
      </div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div><div className="top-kicker">VIDEO SEARCH STUDIO</div><h1>{titleFor(page)}</h1></div><div className="topbar-actions"><span className={`api-status ${apiOnline ? 'connected' : ''}`}><span />{apiOnline ? 'API ONLINE' : 'API OFFLINE'}</span><button className="icon-button" title="Refresh library" onClick={() => void loadVideos()}><RefreshCw size={16} /></button><button className="avatar-button" title="Local workspace">VS</button></div></header>
      {(pageError || notice) && <div className={`notice ${pageError ? 'notice-error' : 'notice-success'}`}><span>{pageError || notice}</span><button onClick={() => { setPageError(''); setNotice('') }} aria-label="Dismiss notification"><X size={16} /></button></div>}

      <div className="page-content">
        {page === 'dashboard' && <>
          <section className="hero-panel"><div className="hero-orb orb-one" /><div className="hero-orb orb-two" /><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-dot" /> YOUR PERSONAL VIDEO KNOWLEDGE BASE</div><h2>Make every minute<br /><span>searchable.</span></h2><p>Turn YouTube videos into searchable transcripts. Find ideas, edit passages, and jump straight to the moment that matters.</p><div className="hero-actions"><button className="button button-primary" onClick={() => navigate('new')}><Plus size={16} /> Transcribe a video</button><button className="button button-outline" onClick={() => navigate('search')}><Search size={16} /> Search knowledge base</button></div></div><div className="hero-graphic"><div className="graphic-ring ring-a" /><div className="graphic-ring ring-b" /><div className="graphic-center"><AudioLines size={34} /></div><span className="graphic-label label-top">LOCAL WHISPER</span><span className="graphic-label label-bottom">SEMANTIC INDEX</span></div></section>
          <section className="stats-grid"><StatCard label="VIDEOS IN LIBRARY" value={videos.length} icon={<Film size={18} />} accent="accent-purple" /><StatCard label="TRANSCRIPTS READY" value={completedCount} icon={<Check size={18} />} accent="accent-green" /><StatCard label="PROCESSING QUEUE" value={workingCount} icon={<Clock3 size={18} />} accent="accent-blue" /></section>
          <section className="section-block"><div className="section-heading"><div><div className="eyebrow">YOUR COLLECTION</div><h2>Recently added</h2></div><button className="text-link" onClick={() => navigate('library')}>View all videos <ChevronRight size={15} /></button></div>{videos.length ? <div className="video-grid">{videos.slice(0, 3).map(video => <VideoCard key={video.id} video={video} onOpen={openTranscript} onDelete={deleteVideo} />)}</div> : <EmptyState icon={<BookOpenText size={23} />} title="Your library is empty" body="Add a YouTube link to create your first searchable transcript." action="Add your first video" onAction={() => navigate('new')} />}</section>
        </>}

        {page === 'new' && <section className="workspace-grid"><div className="form-panel"><div className="panel-heading"><div className="panel-icon"><WandSparkles size={20} /></div><div><div className="eyebrow">LOCAL TRANSCRIPTION</div><h2>Bring a video into your library</h2><p>Paste a public YouTube URL. Audio will be downloaded and processed on your machine.</p></div></div><form onSubmit={event => { event.preventDefault(); void startTranscription() }}><label className="field-label" htmlFor="youtube-url">YOUTUBE VIDEO URL</label><div className="url-input-wrap"><Upload size={17} /><input id="youtube-url" value={url} onChange={event => setUrl(event.target.value)} placeholder="https://www.youtube.com/watch?v=..." autoComplete="url" /></div><div className="field-row"><div><label className="field-label" htmlFor="model-select">WHISPER MODEL</label><select id="model-select" className="text-input" value={model} onChange={event => setModel(event.target.value)}>{MODELS.map(item => <option key={item.value} value={item.value}>{item.label} · {item.detail}</option>)}</select></div><div><label className="field-label" htmlFor="device-select">COMPUTE DEVICE</label><select id="device-select" className="text-input" value={device} onChange={event => setDevice(event.target.value)}><option value="auto">Auto detect</option><option value="cpu">CPU</option><option value="cuda">NVIDIA CUDA</option></select></div></div><button className="button button-primary button-wide" disabled={!url.trim() || loading || Boolean(canCancel)}>{loading ? <LoaderCircle className="spin" size={17} /> : <WandSparkles size={17} />}{loading ? 'Starting job…' : 'Start transcription'}<ChevronRight size={16} /></button></form>
          {job && <div className="job-panel"><div className="job-header"><div><div className="eyebrow">TRANSCRIPTION JOB</div><strong>{job.current_step || 'Processing video'}</strong></div><StatusPill status={job.status} /></div><div className="progress-track"><div className="progress-value" style={{ width: `${Math.round((job.progress || 0) * 100)}%` }} /></div><div className="progress-meta"><span>{Math.round((job.progress || 0) * 100)}% complete</span><span>{job.retry_count ? `Retry ${job.retry_count}` : 'Background processing'}</span></div>{job.error_message && <p className="job-error">{job.error_message}</p>}<div className="job-actions">{canCancel && <button className="button button-danger" onClick={() => void cancelJob()}>Cancel job</button>}{job.status === 'failed' && <button className="button button-primary" onClick={() => void retryJob()}>Retry transcription</button>}{job.status === 'completed' && <button className="button button-primary" onClick={() => { const video = videos.find(item => item.id === job.video_id); if (video) void openTranscript(video); else { void loadVideos(); navigate('library') } }}>Open transcript</button>}</div></div>}
          <div className="privacy-box"><div className="privacy-icon"><HardDrive size={17} /></div><div><strong>Private by design</strong><p>Transcription runs locally with Faster-Whisper. Audio, transcripts, and search indexes are stored in your local data directory. The first run downloads model files.</p></div></div>
        </div><aside className="info-panel"><div className="eyebrow">HOW IT WORKS</div><div className="workflow-step"><span>01</span><div><strong>Download audio</strong><p>yt-dlp retrieves the audio track from YouTube.</p></div></div><div className="workflow-step"><span>02</span><div><strong>Transcribe locally</strong><p>Faster-Whisper detects the language and creates timestamped segments.</p></div></div><div className="workflow-step"><span>03</span><div><strong>Build search index</strong><p>SQLite FTS and local embeddings make the transcript searchable.</p></div></div><div className="info-footnote"><CircleHelp size={14} /> Public videos only. Respect copyright and creator permissions.</div></aside></section>}

        {page === 'library' && <section className="section-block"><div className="section-heading library-heading"><div><div className="eyebrow">LOCAL COLLECTION</div><h2>Your video library</h2><p>{videos.length} {videos.length === 1 ? 'video' : 'videos'} saved on this device</p></div><button className="button button-primary" onClick={() => navigate('new')}><Plus size={16} /> Add video</button></div><div className="filter-row"><button className={filter === 'all' ? 'filter-chip selected' : 'filter-chip'} onClick={() => setFilter('all')}>All videos <span>{videos.length}</span></button><button className={filter === 'completed' ? 'filter-chip selected' : 'filter-chip'} onClick={() => setFilter('completed')}>Completed <span>{completedCount}</span></button><button className={filter === 'failed' ? 'filter-chip selected' : 'filter-chip'} onClick={() => setFilter('failed')}>Failed <span>{videos.filter(video => video.status === 'failed').length}</span></button></div>{visibleVideos.length ? <div className="video-grid">{visibleVideos.map(video => <VideoCard key={video.id} video={video} onOpen={openTranscript} onDelete={deleteVideo} />)}</div> : <EmptyState icon={<FolderOpen size={23} />} title="No videos in this view" body="Start a transcription to populate your library. Completed transcripts can be edited and exported." action="New transcription" onAction={() => navigate('new')} />}</section>}

        {page === 'search' && <section className="search-page"><div className="search-intro"><div className="eyebrow">HYBRID TRANSCRIPT SEARCH</div><h2>Find the moment.<br /><span>Not just the video.</span></h2><p>Search across indexed transcripts with keyword matching and semantic similarity.</p></div><div className="search-field"><Search size={19} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search a concept, phrase, or question…" autoFocus /><kbd>ENTER</kbd></div><div className="search-summary">{query.trim().length >= 2 ? loading ? 'Searching your transcripts…' : `${results.length} matching ${results.length === 1 ? 'passage' : 'passages'}` : 'Enter at least two characters to search your transcripts.'}</div>{results.length > 0 && <div className="results-list">{results.map(result => <a className="result-card" key={result.segment_id} href={result.youtube_url} target="_blank" rel="noreferrer"><div className="result-main"><div className="result-video-title">{result.video_title}</div><p>{result.text}</p><div className="result-meta"><span><Clock3 size={13} /> {formatTime(result.start_seconds)}</span><span>Relevance {Number(result.score).toFixed(2)}</span><span>Open in YouTube ↗</span></div></div><ChevronRight size={18} className="result-arrow" /></a>)}</div>}{query.trim().length >= 2 && !loading && results.length === 0 && <EmptyState icon={<Search size={23} />} title="No matching passages" body="Try a different phrase, or make sure a video has finished transcription and indexing." />}</section>}

        {page === 'transcript' && selectedVideo && <section className="transcript-page"><div className="transcript-toolbar"><button className="button button-ghost" onClick={() => navigate('library')}><ArrowLeft size={15} /> Back to library</button><div className="export-buttons"><button className="button button-outline" onClick={() => void exportTranscript('txt')}><ArrowDownToLine size={15} /> TXT</button><button className="button button-outline" onClick={() => void exportTranscript('csv')}><ArrowDownToLine size={15} /> CSV</button></div></div><div className="transcript-video"><div className="transcript-cover">{selectedVideo.thumbnail_url ? <img src={selectedVideo.thumbnail_url} alt="" /> : <Film size={27} />}</div><div><div className="eyebrow">TRANSCRIPT EDITOR</div><h2>{selectedVideo.title}</h2><p>{selectedVideo.channel || 'Unknown channel'} · {segments.length} segments · {selectedVideo.language || 'Language unknown'}</p><a href={`https://www.youtube.com/watch?v=${selectedVideo.youtube_id}`} target="_blank" rel="noreferrer">Open original video ↗</a></div></div><div className="section-heading"><div><h2>Transcript segments</h2><p>Edits are saved locally and reflected in keyword search.</p></div></div>{loading ? <div className="loading-state"><LoaderCircle className="spin" size={22} /> Loading transcript…</div> : segments.length ? <div className="segment-list">{segments.map(segment => <div className="segment-row" key={segment.id}><a className="segment-time" href={`https://www.youtube.com/watch?v=${selectedVideo.youtube_id}&t=${Math.floor(segment.start_seconds)}s`} target="_blank" rel="noreferrer">{formatTime(segment.start_seconds)}<span>↗</span></a><textarea value={segment.draft} rows={Math.max(2, Math.min(6, Math.ceil(segment.draft.length / 105)))} onChange={event => setSegments(current => current.map(item => item.id === segment.id ? { ...item, draft: event.target.value } : item))} aria-label={`Transcript segment ${segment.segment_index}`} /><button className="save-button" onClick={() => void saveSegment(segment)} disabled={savingSegment === segment.id || segment.draft.trim().length === 0} title="Save segment">{savingSegment === segment.id ? <LoaderCircle className="spin" size={15} /> : <Check size={16} />}</button></div>)}</div> : <EmptyState icon={<BookOpenText size={23} />} title="No transcript segments" body="The video may still be processing or its transcription job may have failed." />}</section>}

        {page === 'settings' && <section className="form-panel settings-panel"><div className="panel-heading"><div className="panel-icon"><Settings2 size={20} /></div><div><div className="eyebrow">PREFERENCES</div><h2>Application settings</h2><p>Choose the defaults used for new local transcription jobs.</p></div></div><label className="field-label" htmlFor="settings-model">DEFAULT WHISPER MODEL</label><select id="settings-model" className="text-input" value={settings.model} onChange={event => setSettings(current => ({ ...current, model: event.target.value }))}>{MODELS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select><label className="field-label" htmlFor="settings-device">DEFAULT COMPUTE DEVICE</label><select id="settings-device" className="text-input" value={settings.device} onChange={event => setSettings(current => ({ ...current, device: event.target.value }))}><option value="auto">Auto detect</option><option value="cpu">CPU</option><option value="cuda">NVIDIA CUDA</option></select><label className="field-label" htmlFor="settings-download">AUDIO DOWNLOAD DIRECTORY</label><input id="settings-download" className="text-input" value={settings.download_dir} onChange={event => setSettings(current => ({ ...current, download_dir: event.target.value }))} /><button className="button button-primary settings-save" onClick={() => void saveSettings()}><Check size={16} /> Save preferences</button><div className="settings-note"><HardDrive size={16} /><p>Database, transcript text, and indexes are stored in <code>backend/data/</code>. Downloaded audio is stored separately under the configured audio directory.</p></div></section>}
      </div>
      <footer className="app-footer"><span>VIDEO SEARCH STUDIO <b>2.0</b></span><span>LOCAL-FIRST · NO API KEYS · YOUR DATA STAYS HERE</span></footer>
    </main>
  </div>
}

function titleFor(page: Page): string {
  const titles: Record<Page, string> = {
    dashboard: 'Overview', new: 'New transcription', library: 'Video library',
    search: 'Search transcripts', settings: 'Settings', transcript: 'Transcript editor',
  }
  return titles[page]
}
