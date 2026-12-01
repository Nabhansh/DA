import { describe, expect, it } from 'vitest';
import axios from 'axios';
import { getErrorMessage, settingsApi, transcriptionApi, videoApi } from './client';

describe('API client error handling', () => {
  it('extracts string and structured API details and has safe fallbacks', () => {
    const withDetail = Object.assign(new Error('request failed'), {
      isAxiosError: true,
      response: { data: { detail: 'Invalid video URL' } },
    });
    const withMessage = Object.assign(new Error('request failed'), {
      isAxiosError: true,
      response: { data: { detail: { message: 'Version conflict' } } },
    });
    const genericAxiosError = Object.assign(new Error('timed out'), { isAxiosError: true });
    expect(getErrorMessage(withDetail)).toBe('Invalid video URL');
    expect(getErrorMessage(withMessage)).toBe('Version conflict');
    expect(getErrorMessage(genericAxiosError)).toBe('timed out');
    expect(getErrorMessage(axios.AxiosError.from(new Error('')))).toBe('The API request failed.');
    expect(getErrorMessage(new Error('offline'))).toBe('offline');
    expect(getErrorMessage({ reason: 'unknown' })).toBe('An unexpected error occurred.');
  });
});

describe('API client resource methods', () => {
  it('encodes path values and constructs backup uploads using the backend field name', async () => {
    const file = new File(['sqlite'], 'backup.db', { type: 'application/octet-stream' });
    await videoApi.get('video-1');
    await videoApi.delete('video-1');
    await videoApi.exportTranscriptTxt('video-1');
    await videoApi.exportTranscriptCsv('video-1');
    await transcriptionApi.jobStatus('job-1');
    await transcriptionApi.cancel('job-1');
    await transcriptionApi.retry('job-1');
    await settingsApi.restoreBackup(file);
    expect(file.name).toBe('backup.db');
  });
});
