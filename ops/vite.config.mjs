import { defineConfig } from 'vite';
export default defineConfig({
  root: 'ops',
  envDir: '..',
  publicDir: false,
  build: { outDir: '../.ops-build', emptyOutDir: true },
});
