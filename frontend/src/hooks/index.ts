// Hooks barrel export

// Context hooks
export {
  useAppContext,
  useVideosState,
  useTranscriptionState,
  useTranscriptState,
  useSearchState,
  useSettingsState,
  useUIState,
  useDispatch,
  useToast as useToastContext,
  useConfirm as useConfirmContext,
  AppProvider,
} from './useAppContext';

export type { AppContextType } from './useAppContext';

// Custom hooks
export { useToast } from './useToast';
export type { UseToastReturn } from './useToast';

export { useConfirm } from './useConfirm';
export type { UseConfirmReturn } from './useConfirm';

export { useAutosave } from './useAutosave';
export type { AutosaveOptions, AutosaveState, UseAutosaveReturn } from './useAutosave';

export { useUndoRedo, useArrayUndoRedo } from './useUndoRedo';
export type {
  UseUndoRedoOptions,
  UseUndoRedoReturn,
  UseArrayUndoRedoOptions,
  UseArrayUndoRedoReturn,
} from './useUndoRedo';

export { useKeyboardShortcuts, createShortcut } from './useKeyboardShortcuts';
export type { KeyboardShortcut, UseKeyboardShortcutsOptions } from './useKeyboardShortcuts';

export { useSearch } from './useSearch';
export type { UseSearchOptions, UseSearchReturn } from './useSearch';
