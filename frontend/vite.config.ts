import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5174, proxy: { '/api': 'http://localhost:5191', '/health': 'http://localhost:5191' } },
  preview: { port: 5190, host: '0.0.0.0' }
});
