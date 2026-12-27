import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import packageJson from './package.json';

// https://vitejs.dev/config/
export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'icon-192.png',
        'icon-512.png',
        'icon-maskable-192.png',
        'icon-maskable-512.png',
        'apple-touch-icon.png',
      ],
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // 不將 index.html 釘死在 precache，改用 NetworkFirst 讓每次導航優先拿最新 HTML
        globPatterns: ['**/*.{js,css,ico,png,svg,webmanifest}'],
        globIgnores: ['splash/**'],
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'html-nav-cache',
              networkTimeoutSeconds: 3,
              cacheableResponse: {
                statuses: [200],
              },
            },
          },
        ],
      },
      manifest: {
        name: 'FinTrack AI 財務管家',
        short_name: 'FinTrack',
        description: 'FinTrack AI 財務管家',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#090B10',
        theme_color: '#090B10',
        // 注意：icon 路徑不能寫死開頭的 "/"（絕對路徑會指向網域根目錄，
        // GitHub Pages 專案頁面部署在子路徑下會 404，導致安裝後的 manifest 失效、開起來一片空白）
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  // 關鍵設定：使用相對路徑 './'，這樣無論部署在 GitHub Pages 的哪一層目錄都能正常讀取資源
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    emptyOutDir: false
  },
  server: {
    port: Number(process.env.PORT) || 3000,
    open: true,
    proxy: {
      '/api/invos-mcp': {
        target: 'https://mdata-mcp.invos.com.tw',
        changeOrigin: true,
        rewrite: () => '/invoice/mcp',
      },
    },
  }
});
