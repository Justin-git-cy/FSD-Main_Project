import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const sharedCjsToEsmPlugin = () => ({
  name: 'shared-cjs-to-esm',
  transform(code, id) {
    if (/[\\/]shared[\\/]scoring\.js$/.test(id)) {
      return {
        code: code.replace(/module\.exports\s*=\s*\{/, 'export {'),
        map: null,
      };
    }
    return null;
  },
});

export default defineConfig({
  plugins: [
    sharedCjsToEsmPlugin(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['viewpoint-mark.svg', 'fonts/fonts.css', 'fonts/*.woff2'],
      manifest: {
        name: 'ViewPoint — Bangalore Field Guide',
        short_name: 'ViewPoint',
        description:
          'Climate-aware field guide for off-beat trekking trails, forts, and heritage ruins around Bangalore.',
        theme_color: '#131a16',
        background_color: '#eeeade',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/logo192.png', sizes: '192x192', type: 'image/png' },
          { src: '/logo512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /\/api\/(locations|categories)/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'vp-api-cache',
              networkTimeoutSeconds: 4,
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 86400,
              },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'build',
    emptyOutDir: true,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/setupTests.js',
    include: ['src/**/*.test.{js,jsx}'],
    exclude: ['e2e/**', 'backend/**', 'node_modules/**'],
  },
});
