import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const video = {
  id: 'video-1',
  youtube_id: 'youtube-test-001',
  title: 'Deterministic Video',
  channel: 'Test Channel',
  thumbnail_url: null,
  duration_seconds: 60,
  language: 'en',
  status: 'completed',
  model_used: 'base',
  created_at: '2026-01-01T00:00:00Z',
  completed_at: null,
  segment_count: 2,
};
const segments = [
  {
    id: 'segment-1',
    segment_index: 0,
    start_seconds: 5,
    end_seconds: 10,
    text: 'Original transcript words',
    edited_text: null,
    confidence: 0.99,
  },
  {
    id: 'segment-2',
    segment_index: 1,
    start_seconds: 12,
    end_seconds: 18,
    text: 'Second transcript passage',
    edited_text: null,
    confidence: 0.98,
  },
];
const result = (id: string, text: string, score = 0.9) => ({
  segment_id: id,
  video_id: video.id,
  video_title: video.title,
  text,
  start_seconds: 5,
  end_seconds: 10,
  score,
  youtube_url: `https://youtube.test/${id}`,
});

async function mockApi(
  page: Page,
  options: {
    saveStatus?: number;
    failFirstSave?: boolean;
    searchStatus?: number;
    empty?: boolean;
    emptyLibrary?: boolean;
    pagination?: boolean;
  } = {}
) {
  const calls: { path: string; body?: Record<string, unknown> }[] = [];
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://127.0.0.1:8001') {
      if (url.origin === 'http://127.0.0.1:5173') return route.continue();
      return route.abort();
    }
    const path = url.pathname.replace('/api', '');
    const body = route.request().postDataJSON?.() as Record<string, unknown> | undefined;
    calls.push({ path: `${path}${url.search}`, body });
    const fulfill = (data: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: {
          'access-control-allow-origin': 'http://127.0.0.1:5173',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': '*',
        },
        body: JSON.stringify(data),
      });
    if (route.request().method() === 'OPTIONS') return fulfill({}, 204);
    if (path === '/health' || path === '/') return fulfill({ status: 'ok' });
    if (path === '/videos/' && route.request().method() === 'GET')
      return fulfill(options.emptyLibrary ? [] : [video]);
    if (path === `/videos/${video.id}/segments`) return fulfill(segments);
    if (path.startsWith('/videos/segments/')) {
      const saveCalls = calls.filter((call) => call.path.startsWith('/videos/segments/')).length;
      const status = options.failFirstSave && saveCalls === 1 ? 500 : (options.saveStatus ?? 200);
      return fulfill(
        status === 200
          ? { ...segments[0], text: body?.text }
          : { detail: status === 409 ? 'Conflict' : 'Temporary save failure' },
        status
      );
    }
    if (path === '/search/' || path === '/search') {
      if (options.searchStatus)
        return fulfill({ detail: 'Search unavailable' }, options.searchStatus);
      const offset = Number(url.searchParams.get('offset') || 0);
      const data = options.empty
        ? []
        : options.pagination && offset === 0
          ? Array.from({ length: 20 }, (_, index) =>
              result(`page-one-${index}`, `Ranked passage ${index}`, 1 - index / 100)
            )
          : offset > 0
            ? [result('result-2', 'Second page result')]
            : [result('result-1', 'Matching result')];
      return fulfill({ query: url.searchParams.get('q'), results: data, count: data.length });
    }
    if (path === '/settings/') return fulfill({ model: 'base', device: 'auto', download_dir: '' });
    if (path === '/settings' && route.request().method() === 'PUT') return fulfill(body);
    if (path.startsWith('/export/'))
      return route.fulfill({
        status: 200,
        contentType: 'text/plain',
        body: 'Deterministic export',
      });
    if (path === '/transcription/start')
      return fulfill({ job_id: 'job-1', video_id: video.id, status: 'processing' });
    if (path.includes('/transcription/job/'))
      return fulfill({ id: 'job-1', video_id: video.id, status: 'completed', progress: 100 });
    return fulfill({ detail: `No mock for ${path}` }, 404);
  });
  return calls;
}

async function openTranscript(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByText('Deterministic Video')).toBeVisible();
  await page.getByRole('button', { name: /open transcript/i }).click();
  await expect(page.getByRole('heading', { name: 'Transcript segments' })).toBeVisible();
  await expect(page.getByLabel('Transcript segment 0')).toHaveValue('Original transcript words');
}

test('starts on dashboard, lists video, opens and edits transcript, autosaves and supports undo/redo', async ({
  page,
}) => {
  const calls = await mockApi(page);
  await openTranscript(page);
  const editor = page.getByLabel('Transcript segment 0');
  await editor.fill('Edited deterministic transcript');
  await expect
    .poll(() => calls.filter((call) => call.path.startsWith('/videos/segments/')).length, {
      timeout: 8000,
    })
    .toBe(1);
  await expect(editor).toHaveValue('Edited deterministic transcript');
  await page.getByRole('button', { name: /undo/i }).click();
  await expect(editor).toHaveValue('Original transcript words');
  await expect
    .poll(() => calls.filter((call) => call.path.startsWith('/videos/segments/')).length, {
      timeout: 8000,
    })
    .toBe(2);
  await page.getByRole('button', { name: /redo/i }).click();
  await expect(editor).toHaveValue('Edited deterministic transcript');
  await expect
    .poll(() => calls.filter((call) => call.path.startsWith('/videos/segments/')).length, {
      timeout: 8000,
    })
    .toBe(3);
  await page.keyboard.press('Control+z');
  await expect(editor).toHaveValue('Original transcript words');
  await expect
    .poll(() => calls.filter((call) => call.path.startsWith('/videos/segments/')).length, {
      timeout: 8000,
    })
    .toBe(4);
  await page.keyboard.press('Control+y');
  await expect(editor).toHaveValue('Edited deterministic transcript');
  await expect
    .poll(() => calls.filter((call) => call.path.startsWith('/videos/segments/')).length, {
      timeout: 8000,
    })
    .toBe(5);
});

test('preserves local text on version conflict', async ({ page }) => {
  await mockApi(page, { saveStatus: 409 });
  await openTranscript(page);
  const editor = page.getByLabel('Transcript segment 0');
  await editor.fill('Local edit survives conflict');
  await expect(
    page.getByText('Server has newer changes. Please refresh to see latest.', { exact: true })
  ).toBeVisible({ timeout: 8000 });
  await expect(editor).toHaveValue('Local edit survives conflict');
});

test('searches, remembers history, selects/deletes entries, clears query and renders empty states', async ({
  page,
}) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByRole('button', { name: /search knowledge base/i }).click();
  const search = page.getByRole('searchbox', { name: 'Search transcripts' });
  await search.fill('concept phrase');
  await expect(page.getByText('Matching result')).toBeVisible();
  await page.getByRole('button', { name: 'Show recent searches' }).click();
  const historyQuery = page.getByRole('button', { name: /concept phrase 1 result/ });
  await expect(historyQuery).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Search transcripts' }).click();
  await page.getByRole('button', { name: 'Show recent searches' }).click();
  await expect(page.getByRole('button', { name: /concept phrase 1 result/ })).toBeVisible();
  const restoredHistoryQuery = page.getByRole('button', { name: /concept phrase 1 result/ });
  await restoredHistoryQuery.click();
  await expect(page.getByText('Matching result')).toBeVisible();
  await page.getByRole('button', { name: 'Show recent searches' }).click();
  await page.getByRole('button', { name: /remove "concept phrase" from history/i }).click();
  await expect(page.getByText('RECENT SEARCHES')).toHaveCount(0);
  await search.fill('');
  await expect(page.getByText('Matching result')).toHaveCount(0);
});

test('shows an explicit no-results state', async ({ page }) => {
  await mockApi(page, { empty: true });
  await page.goto('/');
  await page.getByRole('button', { name: /search knowledge base/i }).click();
  await page.getByRole('searchbox', { name: 'Search transcripts' }).fill('no matches');
  await expect(page.getByRole('heading', { name: 'No matching passages' })).toBeVisible();
});

test('starts a mocked transcription job and exports the transcript', async ({ page }) => {
  const calls = await mockApi(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'New transcription' }).click();
  await page
    .getByLabel('YOUTUBE VIDEO URL')
    .fill('https://www.youtube.com/watch?v=youtube-test-001');
  await page.getByRole('button', { name: /start transcription/i }).click();
  await expect(page.getByText(/transcription completed/i)).toBeVisible({ timeout: 6000 });
  expect(calls.some((call) => call.path === '/transcription/start')).toBeTruthy();

  await openTranscript(page);
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /txt/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('youtube-test-001.txt');
});

test('recovers a failed autosave through retry', async ({ page }) => {
  const calls = await mockApi(page, { failFirstSave: true });
  await openTranscript(page);
  await page.getByLabel('Transcript segment 0').fill('Retry this local edit');
  await expect
    .poll(() => calls.filter((call) => call.path.startsWith('/videos/segments/')).length, {
      timeout: 12000,
    })
    .toBeGreaterThanOrEqual(2);
  await expect(page.getByText('All changes saved')).toBeVisible({ timeout: 12000 });
});

test('navigation during an in-flight failed save does not update the unmounted editor', async ({
  page,
}) => {
  await mockApi(page);
  let resolveSaveStarted: () => void = () => undefined;
  const saveStarted = new Promise<void>((resolve) => {
    resolveSaveStarted = resolve;
  });
  await page.route('**/api/videos/segments/**', async (route) => {
    resolveSaveStarted();
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ detail: 'Save failed' }),
    });
  });
  await openTranscript(page);
  await page.getByLabel('Transcript segment 0').fill('Edit while navigating away');
  await saveStarted;
  await page.getByRole('button', { name: /back to library/i }).click();
  await expect(page.getByRole('heading', { name: 'Your video library' })).toBeVisible();
});

test('keeps ranked search results across pagination', async ({ page }) => {
  const calls = await mockApi(page, { pagination: true });
  await page.goto('/');
  await page.getByRole('button', { name: /search knowledge base/i }).click();
  await page.getByRole('searchbox', { name: 'Search transcripts' }).fill('ranking test');
  await expect(page.getByText('Ranked passage 0')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByText('Second page result')).toBeVisible();
  expect(
    calls.some((call) => call.path.startsWith('/search') && call.path.includes('offset=20'))
  ).toBeTruthy();
  await expect(page.getByText('Ranked passage 0').first()).toBeVisible();
});

test('reports search errors and provides recovery by retry', async ({ page }) => {
  const calls = await mockApi(page, { searchStatus: 503 });
  await page.goto('/');
  await page.getByRole('button', { name: /search knowledge base/i }).click();
  await page.getByRole('searchbox', { name: 'Search transcripts' }).fill('network failure');
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
  expect(calls.some((call) => call.path.startsWith('/search'))).toBeTruthy();
});

test('switches persistent themes and saves settings', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  const initialTheme = await page.locator('.app-shell').getAttribute('data-theme');
  const toggle = page.locator('.theme-toggle');
  await toggle.click();
  const switchedTheme = initialTheme === 'light' ? 'dark' : 'light';
  await expect(page.locator('.app-shell')).toHaveAttribute('data-theme', switchedTheme);
  await page.reload();
  await expect(page.locator('.app-shell')).toHaveAttribute('data-theme', switchedTheme);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Application settings' })).toBeVisible();
  await page.getByRole('button', { name: /save preferences/i }).click();
});

test('provides mobile navigation and handles an empty library', async ({ page }) => {
  await mockApi(page, { emptyLibrary: true });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toBeVisible();
  await expect(page.getByText('Your library is empty')).toBeVisible();
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 320);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});

test('supports keyboard skip navigation and reduced-motion preferences', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');

  const skipLink = page.getByRole('link', { name: 'Skip to content' });
  await page.keyboard.press('Tab');
  await expect(skipLink).toBeFocused();
  expect(await skipLink.evaluate((element) => element.getBoundingClientRect().top)).toBeGreaterThan(
    0
  );
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const transitionDuration = await page
    .locator('body')
    .evaluate((element) => Number.parseFloat(getComputedStyle(element).transitionDuration));
  expect(transitionDuration).toBeLessThan(0.001);
});

test('traps and restores keyboard focus in the delete confirmation dialog', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  const deleteButton = page.getByRole('button', { name: 'Delete video' });
  await deleteButton.click();

  const dialog = page.getByRole('dialog', { name: 'Delete video and transcript?' });
  const cancel = dialog.getByRole('button', { name: 'Cancel' });
  const confirm = dialog.getByRole('button', { name: 'Delete' });
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(cancel).toBeFocused();

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(deleteButton).toBeFocused();
});

test('has no automated WCAG 2.2 AA violations across primary application pages', async ({
  page,
}) => {
  await mockApi(page);
  await page.goto('/');
  if ((await page.locator('.app-shell').getAttribute('data-theme')) !== 'dark') {
    await page.locator('.theme-toggle').click();
  }

  const pages = [
    { name: 'Dashboard', heading: 'Overview' },
    { name: 'New transcription', heading: 'New transcription' },
    { name: 'Video library', heading: 'Video library' },
    { name: 'Search transcripts', heading: 'Search transcripts' },
    { name: 'Settings', heading: 'Settings' },
  ];

  for (const item of pages) {
    if (item.name !== 'Dashboard') {
      await page.getByRole('button', { name: item.name }).click();
    }
    await expect(page.getByRole('heading', { name: item.heading, level: 1 })).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      results.violations,
      `${item.name}: ${JSON.stringify(results.violations, null, 2)}`
    ).toEqual([]);
  }

  await page.getByRole('button', { name: 'Overview' }).click();
  await page.getByRole('button', { name: /open transcript/i }).click();
  await expect(page.getByRole('heading', { name: 'Transcript segments' })).toBeVisible();
  const darkEditorResults = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    darkEditorResults.violations,
    `Transcript editor (dark theme): ${JSON.stringify(darkEditorResults.violations, null, 2)}`
  ).toEqual([]);

  await page.getByRole('button', { name: /back to library/i }).click();
  await page.getByRole('button', { name: 'Overview' }).click();
  if ((await page.locator('.app-shell').getAttribute('data-theme')) !== 'dark') {
    await page.locator('.theme-toggle').click();
  }
  await page.getByRole('button', { name: 'Overview' }).click();
  await page.locator('.theme-toggle').click();
  for (const item of pages) {
    if (item.name !== 'Dashboard') {
      await page.getByRole('button', { name: item.name }).click();
    }
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      results.violations,
      `${item.name} (light theme): ${JSON.stringify(results.violations, null, 2)}`
    ).toEqual([]);
  }

  await page.getByRole('button', { name: 'Overview' }).click();
  await page.getByRole('button', { name: /open transcript/i }).click();
  await expect(page.getByRole('heading', { name: 'Transcript segments' })).toBeVisible();
  const editorResults = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    editorResults.violations,
    `Transcript editor: ${JSON.stringify(editorResults.violations, null, 2)}`
  ).toEqual([]);
});
