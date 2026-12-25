import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/  |  https://vitest.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Makes the built app installable and usable offline: https://vite-pwa-org.netlify.app
    // Not active in `npm run dev`; use `npm run build` and `npm run preview` to try it.
    VitePWA({
      registerType: 'prompt', // a new version waits for the Update button (see AppStatus.tsx)
      workbox: { globPatterns: ['**/*.{html,js,css,svg,png}'] }, // the files saved for offline use
      includeManifestIcons: false, // already in that list
      manifest: {
        name: 'Cadence',
        short_name: 'Cadence',
        description: 'Initiative tracker for tabletop RPGs',
        display: 'standalone',
        theme_color: '#6a3d9e',
        background_color: '#f4f1ea',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          // Android may crop this one to a circle or another shape.
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  // Relative asset paths so the built site works under any URL path (e.g. GitHub Pages /cadence/).
  base: './',
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
