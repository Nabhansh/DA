import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AppProvider, useAppContext, useConfirm, useSearchState, useUIState } from './AppContext';

function ThemeHarness() {
  const { state, dispatch } = useAppContext();
  return (
    <button
      onClick={() =>
        dispatch({ type: 'UI_SET_THEME', payload: state.ui.theme === 'dark' ? 'light' : 'dark' })
      }
    >
      {state.ui.theme}
    </button>
  );
}

function HistoryHarness() {
  const { state } = useAppContext();
  return <output>{state.search.history.map((item) => item.query).join(',')}</output>;
}

function ActionsHarness() {
  const { state, showToast, hideToast, showConfirm, hideConfirm, registerShortcuts } =
    useAppContext();
  const { navigate, page } = useUIState();
  const search = useSearchState();
  const confirm = useConfirm();
  useEffect(
    () =>
      registerShortcuts([
        {
          key: 'k',
          ctrlKey: true,
          action: () => showToast({ type: 'success', message: 'Shortcut', duration: 0 }),
          description: 'test',
        },
      ]),
    [registerShortcuts, showToast]
  );
  return (
    <>
      <output>
        {page}:{search.query}:{confirm.confirmDialog?.title ?? 'none'}
      </output>
      <output>{state.ui.toasts.map((toast) => toast.message).join(',')}</output>
      <button onClick={() => navigate('search')}>Navigate</button>
      <button onClick={() => showToast({ type: 'info', message: 'Notice', duration: 0 })}>
        Toast
      </button>
      <button onClick={() => hideToast('missing')}>Hide toast</button>
      <button
        onClick={() =>
          showConfirm({
            title: 'Delete',
            message: 'Remove item?',
            onConfirm: vi.fn(),
            onCancel: vi.fn(),
          })
        }
      >
        Confirm
      </button>
      <button onClick={hideConfirm}>Hide confirm</button>
      <input aria-label='Text field' />
    </>
  );
}

describe('theme preference', () => {
  it('follows system preference when no saved choice exists and switches without reload', async () => {
    vi.mocked(window.localStorage.getItem).mockReturnValue(null);
    vi.mocked(window.matchMedia).mockImplementation(() => ({
      matches: true,
      media: '',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    render(
      <StrictMode>
        <AppProvider>
          <ThemeHarness />
        </AppProvider>
      </StrictMode>
    );
    expect(await screen.findByRole('button', { name: 'light' })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'light' }));
    });
    expect(screen.getByRole('button', { name: 'dark' })).toBeInTheDocument();
    expect(window.localStorage.setItem).toHaveBeenCalledWith('theme', 'dark');
  });

  it('restores a saved theme ahead of the system preference', async () => {
    vi.mocked(window.localStorage.getItem).mockImplementation((key) =>
      key === 'theme' ? 'dark' : null
    );
    vi.mocked(window.matchMedia).mockImplementation(() => ({
      matches: true,
      media: '',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    render(
      <StrictMode>
        <AppProvider>
          <ThemeHarness />
        </AppProvider>
      </StrictMode>
    );
    expect(await screen.findByRole('button', { name: 'dark' })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });

  it('restores persisted search history during initial state creation', async () => {
    const stored = [{ query: 'local search', timestamp: 123, resultCount: 4 }];
    vi.mocked(window.localStorage.getItem).mockImplementation((key) =>
      key === 'searchHistory' ? JSON.stringify(stored) : null
    );
    render(
      <AppProvider>
        <HistoryHarness />
      </AppProvider>
    );
    expect(await screen.findByText('local search')).toBeInTheDocument();
    expect(window.localStorage.setItem).toHaveBeenCalledWith(
      'searchHistory',
      JSON.stringify(stored)
    );
  });
});

describe('context actions and storage failures', () => {
  it('exposes navigation, toast, confirmation and keyboard shortcut actions', async () => {
    render(
      <AppProvider>
        <ActionsHarness />
      </AppProvider>
    );
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Navigate' })));
    expect(screen.getByText('search::none')).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Confirm' })));
    expect(screen.getByText('search::Delete')).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Hide confirm' })));
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
    });
    expect(screen.getByText('Shortcut')).toBeInTheDocument();
    const input = screen.getByRole('textbox', { name: 'Text field' });
    fireEvent.keyDown(input, { key: 'k', ctrlKey: true });
    expect(screen.getByText('Shortcut')).toBeInTheDocument();
  });

  it('ignores malformed history and unavailable storage without crashing', async () => {
    vi.mocked(window.localStorage.getItem).mockImplementation((key) => {
      if (key === 'searchHistory') return '{bad json';
      throw new Error('storage blocked');
    });
    vi.mocked(window.localStorage.setItem).mockImplementation(() => {
      throw new Error('storage blocked');
    });
    const { container } = render(
      <AppProvider>
        <HistoryHarness />
      </AppProvider>
    );
    expect(container.querySelector('output')?.textContent).toBe('');
    expect(document.documentElement).toHaveAttribute('data-theme');
  });

  it('requires consumers to be mounted under the provider', () => {
    function OutsideProvider() {
      useAppContext();
      return null;
    }
    expect(() => render(<OutsideProvider />)).toThrow(
      'useAppContext must be used within an AppProvider'
    );
  });
});
