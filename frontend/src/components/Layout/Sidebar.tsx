import { NavLink } from 'react-router-dom'
import { motion } from 'framer-motion'
import { LayoutDashboard, PlusCircle, Library, Search, Settings, Mic } from 'lucide-react'

const navItems = [
    { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/new', icon: PlusCircle, label: 'New Transcription' },
    { to: '/library', icon: Library, label: 'Video Library' },
    { to: '/search', icon: Search, label: 'Global Search' },
    { to: '/settings', icon: Settings, label: 'Settings' },
]

export default function Sidebar() {
    return (
        <motion.aside
            initial={{ x: -60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            className="w-56 h-full bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 flex flex-col py-6"
        >
            <div className="px-5 mb-8 flex items-center gap-2">
                <Mic className="text-indigo-500" size={22} />
                <span className="font-semibold text-sm tracking-tight">Video Search Studio</span>
            </div>
            <nav className="flex-1 px-3 space-y-1">
                {navItems.map(({ to, icon: Icon, label }) => (
                    <NavLink key={to} to={to}
                        className={({ isActive }) =>
                            `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${isActive
                                ? 'bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 font-medium'
                                : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                            }`
                        }
                    >
                        <Icon size={16} />{label}
                    </NavLink>
                ))}
            </nav>
        </motion.aside>
    )
}