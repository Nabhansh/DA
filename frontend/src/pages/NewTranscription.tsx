import { useState, useRef } from 'react'
import { motion } from 'framer-motion'
import { Link2, Play, Loader2, AlertCircle, CheckCircle } from 'lucide-react'
import { transcriptionApi } from '../api/client'

const MODELS = [
    { value: 'tiny', label: 'Tiny', desc: 'Fastest, lowest accuracy' },
    { value: 'base', label: 'Base', desc: 'Balanced (recommended)' },
    { value: 'small', label: 'Small', desc: 'Better accuracy' },
    { value: 'medium', label: 'Medium', desc: 'High accuracy' },
    { value: 'large-v3', label: 'Large v3', desc: 'Best accuracy, slowest' },
]

export default function NewTranscription() {
    const [url, setUrl] = useState('')
    const [model, setModel] = useState('base')
    const [device, setDevice] = useState('auto')
    const [status, setStatus] = useState<'idle' | 'validating' | 'starting' | 'processing' | 'done' | 'error'>('idle')
    const [progress, setProgress] = useState(0)
    const [step, setStep] = useState('')
    const [error, setError] = useState('')
    const [videoId, setVideoId] = useState('')
    const jobRef = useRef<string>('')
    const pollRef = useRef<number>()

    const ytId = url.match(/(?:v=|youtu\.be\/)([\w-]{11})/)?.[1]

    const handleStart = async () => {
        if (!url.trim()) return
        setStatus('starting')
        setError('')
        try {
            const { data } = await transcriptionApi.start(url, model, device)
            jobRef.current = data.job_id
            setVideoId(data.video_id)
            setStatus('processing')
            pollRef.current = window.setInterval(async () => {
                const { data: job } = await transcriptionApi.jobStatus(jobRef.current)
                setProgress(job.progress)
                setStep(job.current_step)
                if (job.status === 'completed') {
                    clearInterval(pollRef.current)
                    setStatus('done')
                } else if (job.status === 'failed') {
                    clearInterval(pollRef.current)
                    setError(job.error_message || 'Transcription failed')
                    setStatus('error')
                } else if (job.status === 'cancelled') {
                    clearInterval(pollRef.current)
                    setStatus('idle')
                }
            }, 1500)
        } catch (e: any) {
            setError(e.response?.data?.detail?.message || e.message)
            setStatus('error')
        }
    }

    const handleCancel = async () => {
        if (jobRef.current) {
            await transcriptionApi.cancel(jobRef.current)
            clearInterval(pollRef.current)
            setStatus('idle')
        }
    }

    return (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            className="max-w-2xl mx-auto p-8 space-y-6">
            <h1 className="text-2xl font-semibold">New Transcription</h1>

            {/* URL Input */}
            <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">YouTube URL</label>
                <div className="flex gap-2">
                    <div className="relative flex-1">
                        <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                        <input
                            className="w-full pl-9 pr-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            placeholder="https://www.youtube.com/watch?v=..."
                            value={url} onChange={e => setUrl(e.target.value)}
                            disabled={status === 'processing'}
                        />
                    </div>
                </div>
            </div>

            {/* Video Preview */}
            {ytId && (
                <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700">
                    <img src={`https://img.youtube.com/vi/${ytId}/hqdefault.jpg`}
                        alt="Thumbnail" className="w-full h-48 object-cover" />
                </div>
            )}

            {/* Model Selection */}
            <div className="space-y-2">
                <label className="text-sm font-medium">Whisper Model</label>
                <div className="grid grid-cols-5 gap-2">
                    {MODELS.map(m => (
                        <button key={m.value}
                            onClick={() => setModel(m.value)}
                            className={`p-2 rounded-lg border text-xs text-center transition-all ${model === m.value
                                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                                    : 'border-gray-200 dark:border-gray-700 hover:border-indigo-300'
                                }`}>
                            <div className="font-medium">{m.label}</div>
                            <div className="text-gray-400 mt-0.5 text-[10px]">{m.desc}</div>
                        </button>
                    ))}
                </div>
            </div>

            {/* Device */}
            <div className="flex gap-3">
                {['auto', 'cpu', 'cuda'].map(d => (
                    <button key={d} onClick={() => setDevice(d)}
                        className={`px-3 py-1.5 rounded-lg border text-sm ${device === d ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900 text-indigo-700' : 'border-gray-200 dark:border-gray-700'
                            }`}>
                        {d.toUpperCase()}
                    </button>
                ))}
            </div>

            {/* Progress */}
            {status === 'processing' && (
                <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                        <span className="text-gray-500">{step}</span>
                        <span className="font-medium">{Math.round(progress * 100)}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-200 dark:bg-gray-700">
                        <motion.div className="h-2 rounded-full bg-indigo-500"
                            animate={{ width: `${progress * 100}%` }} transition={{ duration: 0.4 }} />
                    </div>
                </div>
            )}

            {/* Status Messages */}
            {status === 'error' && (
                <div className="flex items-center gap-2 text-red-600 dark:text-red-400 text-sm bg-red-50 dark:bg-red-950 rounded-lg p-3">
                    <AlertCircle size={16} /> {error}
                </div>
            )}
            {status === 'done' && (
                <div className="flex items-center gap-2 text-green-600 dark:text-green-400 text-sm bg-green-50 dark:bg-green-950 rounded-lg p-3">
                    <CheckCircle size={16} /> Transcription complete!
                    <a href={`/transcript/${videoId}`} className="underline ml-1">View transcript</a>
                </div>
            )}

            {/* Actions */}
            <div className="flex gap-3">
                {status !== 'processing' ? (
                    <button onClick={handleStart} disabled={!url.trim() || status === 'done'}
                        className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                        <Play size={15} /> Start Transcription
                    </button>
                ) : (
                    <button onClick={handleCancel}
                        className="flex items-center gap-2 px-5 py-2.5 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700">
                        <Loader2 size={15} className="animate-spin" /> Cancel
                    </button>
                )}
            </div>
        </motion.div>
    )
}