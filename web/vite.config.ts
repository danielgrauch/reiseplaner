import { defineConfig } from 'vite';
export default defineConfig({
  server: { port: 5173, proxy: { '/api': { target: 'http://127.0.0.1:7071', changeOrigin: true } } },
  build: { outDir: 'dist' }
});
