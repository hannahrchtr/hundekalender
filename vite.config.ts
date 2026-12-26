import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Feste Zeitzone für Tests, damit die Zeitumstellung überall gleich geprüft wird.
if (process.env.VITEST) process.env.TZ ??= 'Europe/Berlin'

export default defineConfig({
  // Relativ, damit die App unter https://<name>.github.io/<repo>/ mit jedem Repo-Namen läuft.
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'icon.svg'],
      manifest: {
        id: 'gesundheitskalender',
        lang: 'de',
        name: 'Gesundheitskalender für Hunde',
        short_name: 'Gesundheit',
        description: 'Atemfrequenz, Symptome, Medikamente und Termine deines Hundes an einem Ort.',
        theme_color: '#1565c0',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/setupTests.ts'],
    passWithNoTests: true,
    server: {
      // MUI v9 imports react-transition-group via a directory path that Node
      // ESM resolution rejects under jsdom; inlining these forces Vite to
      // bundle them so the tests can resolve the modules.
      deps: {
        inline: ['@mui/material', '@mui/icons-material', 'react-transition-group'],
      },
    },
  },
})
