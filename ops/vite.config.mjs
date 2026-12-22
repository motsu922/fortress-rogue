import { defineConfig } from 'vite';
export default defineConfig({
  root: 'ops',
  cacheDir: '../node_modules/.vite-ops',
  base: './',
  envDir: '..',
  publicDir: false,
  build: { outDir: '../.ops-build', emptyOutDir: true },
});
