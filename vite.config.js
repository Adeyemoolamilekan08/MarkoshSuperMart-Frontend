import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // 'prompt': a new version waits until staff press "Update now" (see src/update.jsx).
      registerType: 'prompt',
      devOptions: { enabled: true },
      manifest: {
        name: 'Markosh Super Mart',
        short_name: 'Markosh',
        description: 'Markosh Super Mart store system: POS, stock, sales and reports.',
        id: '/',
        scope: '/',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#0f766e',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: { navigateFallback: '/index.html', globPatterns: ['**/*.{js,css,html,svg}'] },
    }),
  ],
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
});
