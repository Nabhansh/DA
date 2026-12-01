# Phase 2: Frontend Architecture & UX Engineering - Implementation Plan

## Overview

This document tracks the implementation of Phase 2, building upon the existing 10 extracted leaf components and 61 passing tests.

---

## Phase 2.1: Global State Management

### Tasks

- [ ] Create `AppContext` with `useReducer`
- [ ] Define strongly typed application state interfaces
- [ ] Create centralized action types and reducers
- [ ] Implement error and loading state management
- [ ] Separate frequently changing state into dedicated contexts
- [ ] Ensure no unnecessary re-renders

### Files to Create

- `src/context/AppContext.tsx`
- `src/context/types.ts`
- `src/reducers/appReducer.ts`
- `src/hooks/useAppContext.ts`

---

## Phase 2.2: Custom Hooks

### Tasks

- [ ] `useToast` - Toast notification system
- [ ] `useConfirm` - Confirmation dialogs
- [ ] `useAutosave` - Debounced autosave with retry
- [ ] `useUndoRedo` - Undo/redo for transcript editing
- [ ] `useKeyboardShortcuts` - Keyboard shortcut handling
- [ ] `useSearch` - Search with debouncing, race condition protection

### Requirements for Each Hook

- Proper cleanup of event listeners
- Correct React effect dependencies
- No stale closures
- No unnecessary re-renders
- Fully typed interfaces
- Unit tests for all hooks

### Files to Create

- `src/hooks/useToast.ts`
- `src/hooks/useConfirm.ts`
- `src/hooks/useAutosave.ts`
- `src/hooks/useUndoRedo.ts`
- `src/hooks/useKeyboardShortcuts.ts`
- `src/hooks/useSearch.ts`
- `src/hooks/index.ts`

---

## Phase 2.3: App.tsx Refactoring

### Tasks

- [ ] Extract page components into feature modules
- [ ] Move domain logic into feature modules
- [ ] Move reusable logic into hooks
- [ ] Keep rendering logic clean
- [ ] Remove duplicate implementations
- [ ] Preserve all existing functionality
- [ ] Avoid unnecessary prop drilling
- [ ] Do not create excessively small components without meaningful reason

### Feature Modules to Create

- `src/features/dashboard/`
- `src/features/new-transcription/`
- `src/features/library/`
- `src/features/search/`
- `src/features/transcript-editor/`
- `src/features/settings/`

### Files to Create

- Feature components and hooks
- Updated `App.tsx` using extracted components and contexts

---

## Phase 2.4: Transcript Editing

### Tasks

- [ ] Debounced autosave
- [ ] Save status indicators
- [ ] Retry after save failure
- [ ] Undo/redo integration
- [ ] Keyboard shortcuts
- [ ] Protection against overwriting newer server data
- [ ] Proper handling of component unmounting
- [ ] Do not lose unsaved changes

---

## Phase 2.5: Search Improvements

### Tasks

- [ ] Search race-condition protection (AbortController)
- [ ] Debounced search
- [ ] Search history persistence
- [ ] Clear search history
- [ ] Proper loading and empty states
- [ ] Error recovery
- [ ] Search pagination (where supported by backend)
- [ ] Ensure older responses cannot overwrite newer search results

---

## Phase 2.6: Design System

### Tasks

- [ ] Dark mode
- [ ] Light mode
- [ ] Persistent theme preference
- [ ] Responsive desktop, tablet, and mobile layouts
- [ ] Consistent spacing and typography
- [ ] Accessible focus indicators
- [ ] Consistent toast notifications
- [ ] Confirmation dialogs for destructive operations

### Files to Create

- `src/theme/ThemeContext.tsx`
- `src/theme/theme.css` (CSS variables)
- `src/components/Toast.tsx`
- `src/components/ConfirmDialog.tsx`

---

## Phase 2.7: Browser Testing (Playwright)

### Tasks

- [ ] Install and configure Playwright
- [ ] Write E2E tests for:
  1. Application startup
  2. Dashboard loading
  3. Video listing
  4. Video selection
  5. Transcript loading
  6. Transcript editing
  7. Autosave
  8. Undo/redo
  9. Search
  10. Search history
  11. Theme switching
  12. Settings
  13. Error states
  14. Responsive navigation
- [ ] Use mocked external services (YouTube, AI)
- [ ] No network dependency in E2E tests

---

## Phase 2.8: Quality Gates

### Verification Commands

- [ ] `npm run test:run` - All 61 existing tests pass + new tests
- [ ] `npm run typecheck` - Clean
- [ ] `npm run lint` - Clean
- [ ] `npm run build` - Production build succeeds
- [ ] `npx playwright test` - All E2E tests pass
- [ ] `npm run test:coverage` - ≥ 85% frontend line coverage
- [ ] No console errors during tested workflows
- [ ] No duplicate component implementations
- [ ] No broken existing API integration

---

## Progress Tracking

| Phase                   | Status      | Start Date | Completion Date |
| ----------------------- | ----------- | ---------- | --------------- |
| 2.1 Global State        | Not Started |            |                 |
| 2.2 Custom Hooks        | Not Started |            |                 |
| 2.3 App Refactoring     | Not Started |            |                 |
| 2.4 Transcript Editing  | Not Started |            |                 |
| 2.5 Search Improvements | Not Started |            |                 |
| 2.6 Design System       | Not Started |            |                 |
| 2.7 Browser Testing     | Not Started |            |                 |
| 2.8 Quality Gates       | Not Started |            |                 |

---

## Notes

- Proceed incrementally
- Preserve working functionality throughout
- Run tests after each significant change
- Update PROGRESS.md, TEST_REPORT.md, IMPLEMENTATION_PLAN.md upon completion
