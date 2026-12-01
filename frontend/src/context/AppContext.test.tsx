import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AppProvider, useAppContext } from './AppContext';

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
