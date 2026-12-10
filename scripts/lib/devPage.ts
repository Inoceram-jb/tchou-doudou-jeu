// Serveur de dev Vite (port libre) + Chromium sans GPU, pour les outils de scripts/.
import { chromium, type Page } from '@playwright/test';
import { createServer } from 'vite';

export interface PageSize {
  readonly width: number;
  readonly height: number;
  /** Pixels par pixel CSS (gros plans nets d'un élément du HUD) ; 1 par défaut. */
  readonly scale?: number;
  /** Écran tactile sans survol (téléphone, tablette : page d'accueil, addendum 0.5 A4). */
  readonly touch?: boolean;
}

/** Lance le serveur et le navigateur, donne une page à `run`, puis ferme tout. */
export async function withDevPage<T>(
  size: PageSize,
  run: (page: Page, base: string) => Promise<T>,
): Promise<T> {
  const server = await createServer({
    logLevel: 'warn',
    server: { port: 5190, strictPort: false },
  });
  await server.listen();
  const base = (server.resolvedUrls?.local[0] ?? 'http://localhost:5190/').replace(/\/$/, '');
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      deviceScaleFactor: size.scale ?? 1,
      locale: 'fr-FR', // sinon Chromium est en anglais, et la page aussi (addendum 1.0)
      ...(size.touch ? { hasTouch: true, isMobile: true } : {}),
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => console.error(`erreur de la page : ${e.message}`));
    const result = await run(page, base);
    await context.close();
    return result;
  } finally {
    await browser.close();
    await server.close();
  }
}

/** Laisse le navigateur dessiner deux images (la scène affichée est celle qu'on vient de régler). */
export const twoFrames = (page: Page): Promise<void> =>
  page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );
