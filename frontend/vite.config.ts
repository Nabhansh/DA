import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { configDefaults } from 'vitest/config';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  const backendToken = env.VSS_BACKEND_TOKEN || 'local-development-secret-123456';

  return {
    plugins: [react()],

    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,

      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8001',
          changeOrigin: true,

          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              proxyReq.setHeader('X-VSS-Backend-Token', backendToken);
            });
          },
        },
      },
    },

    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.{test,spec}.{ts,tsx}'],

      coverage: {
        provider: 'v8',
        reporter: ['text', 'json', 'html', 'lcov'],

        include: ['src/**/*.{ts,tsx}'],

        exclude: [
          ...configDefaults.exclude,
          'src/test/**',
          'src/main.tsx',
          'src/vite-env.d.ts',
          'e2e/',
          'test-results/',
          'playwright-report/',
          'dist/',
          '**/*.d.ts',
          '**/*.config.*',
        ],

        thresholds: {
          lines: 85,
          functions: 85,
          branches: 80,
          statements: 85,
        },
      },
    },
  };
});
