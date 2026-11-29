import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { shallot } from '@dylanebert/shallot/vite';

export default defineConfig({
  base: '/open-coasters/recipes/',
  plugins: [svelte(), shallot()],
  build: {
    license: { fileName: 'THIRD-PARTY-NOTICES.md' },
    rollupOptions: { input: 'recipe-controls.ts', output: { entryFileNames: 'controls.js' } },
  },
});
