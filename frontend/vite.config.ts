/// <reference types="vitest" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { devApi } from './devApi.mjs';

const root = path.resolve(__dirname, '..');
// Server-side variables for the local API only. They are not exposed to the browser bundle.
for (const [key, value] of Object.entries(loadEnv('development', root, 'GEMINI_'))) process.env[key] ??= value;

export default defineConfig({
  plugins: [react(), devApi(root)],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    exclude: ['**/node_modules/**', '**/dist/**', '**/e2e/**', '**/.{idea,git,cache,output,temp}/**'],
  },
});
