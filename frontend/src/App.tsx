// Main App component - refactored to use feature modules and global state

import { StrictMode, useEffect } from 'react';
import {
  Activity,
  AudioLines,
  FileSearch,
  FolderOpen,
  HardDrive,
  RefreshCw,
  Settings2,
  Sun,
  Moon,
  Upload,
} from 'lucide-react';
import { AppProvider, useUIState, useAppContext } from './hooks';
import { Dashboard } from './features/dashboard';
import { loadVideos } from './features/dashboard/useDashboard';
import { NewTranscription } from './features/new-transcription';
import { Library } from './features/library';
import { SearchFeature } from './features/search';
import { TranscriptEditor } from './features/transcript-editor';
import { Settings } from './features/settings';
import Notice from './components/Notice';
import NavItem from './components/NavItem';
import ConfirmDialog from './components/ConfirmDialog';
import './styles.css';

// Inner component that has access to context
function AppInner() {
  const { hideToast, dispatch, showToast } = useAppContext();
  const { page, apiOnline, toasts, confirmDialog, theme, navigate } = useUIState();

  // Use the local API during development and the Cloudflare Pages proxy in production.
  const healthUrl = import.meta.env.DEV
    ? 'http://127.0.0.1:8001/api/health'
    : '/api/health';

  // Keep the backend status synchronized with the actual API health.
  useEffect(() => {
    let active = true;
    let checking = false;
    const controller = new AbortController();

    const checkApi = async () => {
      if (checking) return;

      checking = true;

      try {
        const response = await fetch(healthUrl, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });

        if (active) {
          dispatch({
            type: 'UI_SET_API_ONLINE',
            payload: response.ok,
          });
        }
      } catch {
        if (active) {
          dispatch({
            type: 'UI_SET_API_ONLINE',
            payload: false,
          });
        }
      } finally {
        checking = false;
      }
    };

    // Check immediately when the application loads.
    void checkApi();

    // Recheck every 30 seconds.
    const intervalId = window.setInterval(() => {
      void checkApi();
    }, 30000);

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [dispatch, healthUrl]);

  const titleFor = (p: typeof page): string => {
    const titles: Record<typeof page, string> = {
      dashboard: 'Overview',
      new: 'New transcription',
      library: 'Video library',
      search: 'Search transcripts',
      settings: 'Settings',
      transcript: 'Transcript editor',
    };
    return titles[p];
  };

  const handleNavigate = (next: typeof page) => {
    navigate(next);
  };

  return (
    <div className='app-shell' data-theme={theme}>
      <a className='skip-link' href='#main-content'>
        Skip to content
      </a>

      <aside className='sidebar'>
        <div className='brand'>
          <div className='brand-icon'>
            <AudioLines size={21} />
          </div>
          <div>
            <div className='brand-name'>Video Search</div>
            <div className='brand-subtitle'>STUDIO / LOCAL</div>
          </div>
        </div>

        <div className='nav-section-label'>WORKSPACE</div>

        <nav className='nav-list' aria-label='Primary navigation'>
          <NavItem
            active={page === 'dashboard'}
            icon={<Activity size={17} />}
            label='Overview'
            onClick={() => handleNavigate('dashboard')}
          />
          <NavItem
            active={page === 'new'}
            icon={<Upload size={17} />}
            label='New transcription'
            onClick={() => handleNavigate('new')}
          />
          <NavItem
            active={page === 'library' || page === 'transcript'}
            icon={<FolderOpen size={17} />}
            label='Video library'
            onClick={() => handleNavigate('library')}
          />
          <NavItem
            active={page === 'search'}
            icon={<FileSearch size={17} />}
            label='Search transcripts'
            onClick={() => handleNavigate('search')}
          />
        </nav>

        <div className='sidebar-spacer' />

        <div className='sidebar-bottom'>
          <NavItem
            active={page === 'settings'}
            icon={<Settings2 size={17} />}
            label='Settings'
            onClick={() => handleNavigate('settings')}
          />

          <div className='local-status'>
            <span className={`health-dot ${apiOnline ? 'online' : 'offline'}`} />
            <div>
              <strong>
                {apiOnline ? 'Backend connected' : 'Backend unavailable'}
              </strong>
              <small>
                {import.meta.env.DEV
                  ? 'Local API · 127.0.0.1:8001'
                  : 'API · Render backend'}
              </small>
            </div>
          </div>

          <div className='privacy-caption'>
            <HardDrive size={13} /> Your transcripts stay on this machine.
          </div>
        </div>
      </aside>

      <main className='main-area'>
        <header className='topbar'>
          <div>
            <div className='top-kicker'>VIDEO SEARCH STUDIO</div>
            <h1>{titleFor(page)}</h1>
          </div>

          <div className='topbar-actions'>
            <span className={`api-status ${apiOnline ? 'connected' : ''}`}>
              <span />
              {apiOnline ? 'API ONLINE' : 'API OFFLINE'}
            </span>

            <button
              className='icon-button theme-toggle'
              type='button'
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              onClick={() =>
                dispatch({
                  type: 'UI_SET_THEME',
                  payload: theme === 'dark' ? 'light' : 'dark',
                })
              }
            >
              {theme === 'dark' ? (
                <Sun size={16} aria-hidden='true' />
              ) : (
                <Moon size={16} aria-hidden='true' />
              )}
            </button>

            <button
              className='icon-button'
              title='Refresh library'
              aria-label='Refresh library'
              onClick={() => {
                void loadVideos(dispatch, showToast);
              }}
            >
              <RefreshCw size={16} />
            </button>

            <button
              className='avatar-button'
              title='Local workspace'
              type='button'
              aria-label='VS, local workspace'
            >
              VS
            </button>
          </div>
        </header>

        {toasts.length > 0 && (
          <section className='toast-region' aria-label='Notifications'>
            {toasts.map((toast) => (
              <Notice
                key={toast.id}
                type={toast.type}
                onDismiss={() => hideToast(toast.id)}
              >
                {toast.message}
              </Notice>
            ))}
          </section>
        )}

        {confirmDialog && <ConfirmDialog dialog={confirmDialog} />}

        <div className='page-content' id='main-content' tabIndex={-1}>
          {page === 'dashboard' && <Dashboard />}
          {page === 'new' && <NewTranscription />}
          {page === 'library' && <Library />}
          {page === 'search' && <SearchFeature />}
          {page === 'transcript' && <TranscriptEditor />}
          {page === 'settings' && <Settings />}
        </div>

        <footer className='app-footer'>
          <span>
            VIDEO SEARCH STUDIO <b>2.0</b>
          </span>
          <span>LOCAL-FIRST · NO API KEYS · YOUR DATA STAYS HERE</span>
        </footer>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <StrictMode>
      <AppProvider>
        <AppInner />
      </AppProvider>
    </StrictMode>
  );
}
