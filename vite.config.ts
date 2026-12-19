import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  build: { rollupOptions: { input: Object.fromEntries(['index', 'recipes', 'events', 'homes', 'vendors'].map((p) => [p, `${p}.html`])) } },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'icons/*.png', '*.webmanifest'],
      // Each entry page (index.html, recipes.html, …) links its own manifest in public/, so each can be its own Home Screen icon.
      manifest: false,
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'], navigateFallback: 'index.html' }
    })
  ]
});
