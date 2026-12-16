import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Build des pages de l'extension (console d'administration, popup) et du service worker.
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': resolve(__dirname, 'src') } },
  publicDir: 'public',
  build: {
    outDir: 'dist/extension',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: {
        admin: resolve(__dirname, 'admin.html'),
        popup: resolve(__dirname, 'popup.html'),
        background: resolve(__dirname, 'src/background/service-worker.ts'),
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
});
