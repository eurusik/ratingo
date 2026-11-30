import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const LAUNCHER_ORIGIN = 'http://localhost:8080';

export default defineConfig({
  base: '/setup-assets/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    outDir: 'dist',
    assetsDir: '.',
    sourcemap: false,
  },
  server: {
    proxy: { '/setup': LAUNCHER_ORIGIN },
  },
});
