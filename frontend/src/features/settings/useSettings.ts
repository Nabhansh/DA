// Settings feature hook

import { useCallback, useEffect } from 'react';
import { useAppContext, useDispatch } from '../../hooks';
import { settingsApi } from '../../api/client';
import { getErrorMessage } from '../../api/client';
import { DEFAULT_SETTINGS, type AppSettings, type Page } from '../../context/types';

const MODELS = [
  { value: 'tiny', label: 'Tiny', detail: 'Fastest' },
  { value: 'base', label: 'Base', detail: 'Balanced' },
  { value: 'small', label: 'Small', detail: 'More accurate' },
  { value: 'medium', label: 'Medium', detail: 'High accuracy' },
  { value: 'large-v3', label: 'Large v3', detail: 'Best accuracy' },
];

export function useSettings() {
  const { state, showToast } = useAppContext();
  const dispatch = useDispatch();

  const settings = state.settings.settings;
  const loading = state.settings.loading;
  const error = state.settings.error;

  const loadSettings = useCallback(async () => {
    try {
      const response = await settingsApi.get();
      const loaded = { ...DEFAULT_SETTINGS, ...response.data } as AppSettings;
      dispatch({ type: 'SETTINGS_SET', payload: loaded });
    } catch (error) {
      const message = getErrorMessage(error);
      dispatch({ type: 'SETTINGS_SET_ERROR', payload: message });
      showToast({ type: 'error', message });
    }
  }, [dispatch, showToast]);

  const saveSettings = useCallback(
    async (newSettings: AppSettings) => {
      try {
        const response = await settingsApi.update(newSettings);
        const saved = { ...newSettings, ...response.data } as AppSettings;
        dispatch({ type: 'SETTINGS_SET', payload: saved });
        showToast({ type: 'success', message: 'Preferences saved.' });
      } catch (error) {
        const message = getErrorMessage(error);
        dispatch({ type: 'SETTINGS_SET_ERROR', payload: message });
        showToast({ type: 'error', message });
      }
    },
    [dispatch, showToast]
  );

  const updateSetting = useCallback(
    <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      dispatch({ type: 'SETTINGS_SET', payload: { ...settings, [key]: value } });
    },
    [dispatch, settings]
  );

  // Load settings when page is visited
  useEffect(() => {
    if (state.ui.page === 'settings') {
      loadSettings();
    }
  }, [state.ui.page, loadSettings]);

  const navigate = useCallback(
    (page: Page) => {
      dispatch({ type: 'UI_SET_PAGE', payload: page });
    },
    [dispatch]
  );

  return {
    MODELS,
    settings,
    loading,
    error,
    loadSettings,
    saveSettings,
    updateSetting,
    navigate,
  };
}
