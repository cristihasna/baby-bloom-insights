import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { svelteTesting } from '@testing-library/svelte/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [svelte(), svelteTesting()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.ts'],
    // src/lib/env.ts throws on import when these are missing. Dummy values keep tests self-contained.
    env: {
      VITE_AWS_REGION: 'eu-west-1',
      VITE_COGNITO_AUTHORITY: 'https://cognito.test/pool',
      VITE_COGNITO_USER_POOL_CLIENT_ID: 'test-client',
      VITE_COGNITO_DOMAIN: 'auth.test',
      VITE_COGNITO_REDIRECT_SIGN_IN: 'http://localhost:5173/',
      VITE_COGNITO_REDIRECT_SIGN_OUT: 'http://localhost:5173/',
      VITE_API_BASE_URL: 'https://api.test',
    },
  },
});
