import { defineConfig } from 'vite';
export default defineConfig({
  root: 'ops',
  base: './',
  envDir: '..',
  publicDir: false,
  build: { outDir: '../.ops-build', emptyOutDir: true },
});
