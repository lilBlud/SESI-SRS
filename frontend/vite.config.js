import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// https://vite.dev/config/
export default defineConfig({
  server: {
    port: 5196,
    strictPort: true,
    fs: {
      allow: ['..']
    },
    proxy: {
      '/api': 'http://127.0.0.1:5195',
      '/uploads': 'http://127.0.0.1:5195'
    }
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css}'],
        navigateFallback: null,
        globIgnores: [
          '**/vendor-charts*.js',
          '**/AdminTab*.js',
          '**/FutureGenMapModal*.js',
          '**/CorporatePerformanceChart*.js',
          '**/QuizTab*.js',
          '**/ProfileTab*.js',
          '**/GlossaryTab*.js',
          '**/FullLeaderboardModal*.js',
          '**/ImageViewerModal*.js'
        ],
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'sesi-pages-v1',
              networkTimeoutSeconds: 4,
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 5 }
            }
          }
        ]
      },
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'mask-icon.svg'],
      // Single source of truth: public/manifest.json (linked cleanly from index.html)
      manifest: false
    })
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normId = id.replace(/\\/g, '/');
          if (
            normId.includes('/node_modules/react/') ||
            normId.includes('/node_modules/react-dom/') ||
            normId.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (normId.includes('/node_modules/@supabase/')) {
            return 'vendor-supabase';
          }
          if (normId.includes('/node_modules/motion/') || normId.includes('/node_modules/framer-motion/')) {
            return 'vendor-motion';
          }
        }
      }
    }
  }
});
