import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    // Rapier incluye su WASM en base64 (~4 MB). Va en un chunk propio y de carga diferida.
    chunkSizeWarningLimit: 4500,
    rollupOptions: {
      output: {
        manualChunks: { three: ['three'], rapier: ['@dimforge/rapier3d-compat'] },
      },
    },
  },
  // Las simulaciones largas superan los 5 s por defecto si corren todas a la vez.
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // Su versión en módulos no lo dice en su package.json, y Node no la entiende sin ayuda.
    server: { deps: { inline: ['astronomy-engine'] } },
  },
});
