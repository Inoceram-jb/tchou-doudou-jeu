import { defineConfig } from '@playwright/test';

// En headless, Chromium rend la 3D en logiciel (SwiftShader) : quelques images par seconde.
// Un seul worker (pas de concurrence CPU), petite fenêtre et délais généreux.
// Deux serveurs : le serveur de dev (5173) pour tous les tests, et le build de production
// servi par `vite preview` (4173) pour la PWA (service worker, hors ligne).
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  webServer: [
    {
      command: 'npm run dev -- --port 5173',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
    },
    {
      command: 'npx vite build --logLevel warn && npx vite preview --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: true,
      timeout: 180_000,
    },
  ],
  // Le Chromium de Playwright est en anglais : la page s'y afficherait en anglais (addendum 1.0).
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 800, height: 450 },
    locale: 'fr-FR',
  },
});
