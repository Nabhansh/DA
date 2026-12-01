import type React from 'react';
import { render, type RenderOptions } from '@testing-library/react';
import { server } from './server';

// Custom render with providers
export function renderWithProviders(ui: React.ReactElement, options: RenderOptions = {}) {
  return render(ui, {
    wrapper: ({ children }) => children,
    ...options,
  });
}

// Test utilities
export const testUtils = {
  // Wait for async operations
  waitFor: (callback: () => void | Promise<void>, options?: { timeout?: number }) => {
    return new Promise<void>((resolve, reject) => {
      const timeout = options?.timeout ?? 1000;
      const start = Date.now();
      const check = () => {
        try {
          callback();
          resolve();
        } catch (error) {
          if (Date.now() - start > timeout) {
            reject(error);
          } else {
            setTimeout(check, 10);
          }
        }
      };
      check();
    });
  },

  // Simulate typing with delay
  typeText: async (element: HTMLInputElement | HTMLTextAreaElement, text: string) => {
    for (const char of text) {
      element.value += char;
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  },

  // Mock API responses
  mockApi: {
    success: <T extends Record<string, unknown> | unknown[]>(data: T) => HttpResponse.json(data),
    error: (message: string, status = 400) => HttpResponse.json({ detail: message }, { status }),
  },
};

// Export testing library utilities
export { screen, fireEvent, waitFor, act } from '@testing-library/react';
export { userEvent } from '@testing-library/user-event';

// Re-export server for test setup
export { server };

// Import HttpResponse for mockApi
import { HttpResponse } from 'msw';
