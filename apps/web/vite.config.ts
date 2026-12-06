import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { themeInit } from '@ponywen0819/ui-kit/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { manifest } from './src/pwaManifest';

export default defineConfig({
  plugins: [
    react(),
    themeInit(),
    VitePWA({
      registerType: 'autoUpdate',
      // Registered manually in src/app/registerServiceWorker.ts (avoids a workbox-window dependency).
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest,
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest,wasm}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/healthz/],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8080',
      '/healthz': 'http://localhost:8080',
    },
  },
});
