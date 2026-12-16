import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Simulateur ITSM local (ne reproduit pas l'interface EasyVista réelle).
export default defineConfig({
  root: resolve(__dirname, 'simulator'),
  plugins: [react()],
  resolve: { alias: { '@': resolve(__dirname, 'src') } },
  css: { postcss: resolve(__dirname) },
  server: { port: 5175, strictPort: true, host: '127.0.0.1' },
  preview: { port: 5175, strictPort: true, host: '127.0.0.1' },
  build: { outDir: resolve(__dirname, 'dist/simulator'), emptyOutDir: true },
});
