import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  // The Pages workflow sets BASE_PATH to /<repository>/.
  base: process.env.BASE_PATH ?? '/',
  // Port 5173 is fixed: the devcontainer publishes it and the local Cognito redirect points at it.
  server: { host: '::', port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
  plugins: [svelte()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
