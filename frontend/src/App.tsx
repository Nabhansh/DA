import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import Sidebar from './components/Layout/Sidebar'
import TopBar from './components/Layout/TopBar'
import Dashboard from './pages/Dashboard'
import NewTranscription from './pages/NewTranscription'
import VideoLibrary from './pages/VideoLibrary'
import TranscriptEditor from './pages/TranscriptEditor'
import GlobalSearch from './pages/GlobalSearch'
import Settings from './pages/Settings'
import { useThemeStore } from './stores/appStore'

export default function App() {
    const { theme } = useThemeStore()
    return (
        <div className={theme === 'dark' ? 'dark' : ''}>
            <BrowserRouter>
                <div className="flex h-screen bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100 overflow-hidden">
                    <Sidebar />
                    <div className="flex-1 flex flex-col overflow-hidden">
                        <TopBar />
                        <main className="flex-1 overflow-y-auto">
                            <AnimatePresence mode="wait">
                                <Routes>
                                    <Route path="/" element={<Navigate to="/dashboard" replace />} />
                                    <Route path="/dashboard" element={<Dashboard />} />
                                    <Route path="/new" element={<NewTranscription />} />
                                    <Route path="/library" element={<VideoLibrary />} />
                                    <Route path="/transcript/:videoId" element={<TranscriptEditor />} />
                                    <Route path="/search" element={<GlobalSearch />} />
                                    <Route path="/settings" element={<Settings />} />
                                </Routes>
                            </AnimatePresence>
                        </main>
                    </div>
                </div>
            </BrowserRouter>
        </div>
    )
}