import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      // Port 8000 is commonly taken by Splunk on Windows, so the backend
      // runs on 8010 (see README). Change both if you move it again.
      '/api': { target: 'http://127.0.0.1:8010', changeOrigin: true },
    },
  },
});
