import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { AppProvider, useAppContext } from '../../context/AppContext';
import { server } from '../../test/server';
import { NewTranscription } from './NewTranscription';

describe('NewTranscription', () => {
  it('shows a failed job, retries it, and navigates to the library when complete', async () => {
    let polls = 0;
    server.use(
      http.get('*/api/transcription/job/:id', ({ params }) => {
        polls += 1;
        return HttpResponse.json({
          id: params.id,
          video_id: 'video-1',
          status: polls === 1 ? 'failed' : 'completed',
          progress: polls === 1 ? 0 : 1,
          current_step: '',
          error_message: polls === 1 ? 'Network interruption' : null,
          retry_count: polls === 1 ? 1 : 0,
        });
      })
    );
    function PageProbe() {
      return <output data-testid='page'>{useAppContext().state.ui.page}</output>;
    }

    render(
      <AppProvider>
        <PageProbe />
        <NewTranscription />
      </AppProvider>
    );
    fireEvent.change(screen.getByLabelText('YOUTUBE VIDEO URL'), {
      target: { value: 'https://youtu.be/example' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Start transcription' }));

    expect(
      await screen.findByText('Network interruption', {}, { timeout: 5000 })
    ).toBeInTheDocument();
    expect(screen.getByText('Processing video')).toBeInTheDocument();
    expect(screen.getByText(/0\s*% complete/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry transcription' }));

    await screen.findByRole('button', { name: 'Open transcript' }, { timeout: 5000 });
    fireEvent.click(screen.getByRole('button', { name: 'Open transcript' }));
    await waitFor(() => expect(screen.getByTestId('page')).toHaveTextContent('library'));
    expect(polls).toBe(2);
  }, 10_000);
});
