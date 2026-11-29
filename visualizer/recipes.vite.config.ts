import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { shallot } from '@dylanebert/shallot/vite';

export default defineConfig({
  base: '/open-coasters/recipes/',
  plugins: [svelte(), shallot()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    license: { fileName: 'THIRD-PARTY-NOTICES.md' },
    // One license inventory for both entries, without Vite's DOM preload helper in the worker.
    lib: { entry: { controls: 'recipe-controls.ts', 'recipe-worker': 'recipe-worker.ts' }, formats: ['es'] },
    rollupOptions: { output: { entryFileNames: '[name].js', chunkFileNames: 'assets/[name]-[hash].js', minify: true } },
  },
});
