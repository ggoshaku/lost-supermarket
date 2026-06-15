import { defineConfig } from 'vite';

// relative base so the build works under any sub-path (e.g. GitHub Pages /lost-supermarket/)
export default defineConfig({
  base: './',
});
