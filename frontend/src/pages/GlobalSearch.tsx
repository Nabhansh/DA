import { useState, useCallback } from 'react'
import { motion } from 'framer-motion'
import { Search, ExternalLink, Clock } from 'lucide-react'
import { searchApi } from '../api/client'
import { useDebounce } from '../hooks/useSearch'

export default function GlobalSearch() {
    const [q, setQ] = useState('')
    const [results, setResults] = useState<any[]>([])
    const [loading, setLoading] = useState(false)
    const debouncedQ = useDebounce(q, 400)

    const doSearch = useCallback(async (query: string) => {
        if (!query.trim() || query.length < 2) { setResults([]); return }
        setLoading(true)
        try {
            const { data } = await searchApi.search(query)
            setResults(data.results)
        } finally {
            setLoading(false)
        }
    }, [])

    // fire on debounce
    useState(() => { doSearch(debouncedQ) }, [debouncedQ])

    const formatTime = (s: number) => {
        const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60)
        return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
    }

    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-8 max-w-3xl mx-auto space-y-6">
            <h1 className="text-2xl font-semibold">Global Search</h1>
            <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <input
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder='Search across all videos e.g. "explain gradient descent"'
                    value={q} onChange={e => setQ(e.target.value)}
                />
                {loading && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 animate-spin" size={16} />}
            </div>
            {results.map((r, i) => (
                <motion.a key={r.segment_id}
                    href={r.youtube_url} target="_blank" rel="noopener noreferrer"
                    initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                    className="block p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-indigo-300 dark:hover:border-indigo-600 transition-colors group">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <div className="text-xs text-indigo-600 dark:text-indigo-400 font-medium mb-1">{r.video_title}</div>
                            <p className="text-sm text-gray-800 dark:text-gray-200">{r.text}</p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                            <div className="flex items-center gap-1 text-xs text-gray-500">
                                <Clock size={11} />{formatTime(r.start_seconds)}
                            </div>
                            <div className="text-[10px] text-gray-400">score {r.score.toFixed(3)}</div>
                            <ExternalLink size={14} className="text-gray-400 group-hover:text-indigo-500 transition-colors" />
                        </div>
                    </div>
                </motion.a>
            ))}
            {!loading && q.length >= 2 && results.length === 0 && (
                <div className="text-center text-gray-400 py-12">No results found for "{q}"</div>
            )}
        </motion.div>
    )
}