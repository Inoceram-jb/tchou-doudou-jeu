import { defineConfig } from '@playwright/test';

// Référence visuelle (addendum 0.1.1 §A3) : ≈ 12 scènes figées (`freeze=1`), 960×540, comparées
// aux images de tests/visual/golden/ par le comparateur de Playwright (pixelmatch), avec au plus
// 0,5 % de pixels différents par scène. Rendu sans GPU (SwiftShader) : lent mais identique d'un
// lancement à l'autre ; une mise à jour de Playwright (donc de Chromium) impose de régénérer
// la référence, explicitement (`npm run visual:update`).
export default defineConfig({
  testDir: 'tests/visual',
  snapshotPathTemplate: '{testDir}/golden/{arg}{ext}',
  workers: 1,
  timeout: 180_000,
  expect: {
    timeout: 60_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.005, animations: 'disabled' },
  },
  reporter: 'line',
  webServer: {
    command: 'npm run dev -- --port 5173',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 960, height: 540 },
    locale: 'fr-FR',
  },
});
