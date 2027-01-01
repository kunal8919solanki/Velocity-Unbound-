import { defineConfig } from 'vite';

export default defineConfig({
  base: '/Velocity-Unbound-/',
  server: { host: '127.0.0.1', port: 5173, strictPort: false },
  build: { target: 'es2020', chunkSizeWarningLimit: 2000 },
  optimizeDeps: { include: ['three', 'cannon-es'] }
});
