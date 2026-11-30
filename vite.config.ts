import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (/node_modules\/(three|@react-three|three-stdlib|troika)/.test(id)) return 'three';
          if (/node_modules\/(firebase|@firebase)/.test(id)) return 'firebase';
          if (/node_modules\/pdfjs-dist/.test(id)) return 'pdf';
          if (/node_modules\/(@xyflow|d3-)/.test(id)) return 'flow';
          return undefined;
        },
      },
    },
  },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
