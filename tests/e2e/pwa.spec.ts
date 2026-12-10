import { expect, test } from '@playwright/test';

/**
 * PWA (GDD §13 M7 : « Installation via Chrome ; le jeu se lance en mode avion ») : sur le
 * build de production (`vite preview`), manifeste et icônes, service worker actif qui a tout
 * mis en cache, puis rechargement hors ligne : le jeu démarre sans erreur.
 */
test.use({ baseURL: 'http://localhost:4173' });

test('installable, et le jeu se relance hors ligne (mode avion)', async ({ page, context }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  // Addendum 0.5 A3 : la page d'accueil seule n'enregistre pas le service worker (pas de
  // précache de 63 Mo pour un visiteur qui lit), même après le préchargement du jeu.
  const preloaded = page.waitForRequest(/\/assets\/game-[^/]+\.js$/);
  await page.goto('/');
  await preloaded;
  await page.waitForLoadState('networkidle');
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations())).toHaveLength(0);

  await page.goto('/?debug&seed=3&quality=0&nodepot');
  await page.waitForFunction(() => window.__tchou?.ready === true);

  // Manifeste : nom, plein écran, icônes 192 et 512 (dont une « maskable »).
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    return link ? ((await (await fetch(link.href)).json()) as Record<string, unknown>) : null;
  });
  expect(manifest).toMatchObject({ name: 'Tchou-Doudou', display: 'fullscreen', lang: 'fr' });
  // L'application installée ouvre le jeu, pas la page (addendum 0.5 §3.2).
  expect(manifest).toMatchObject({ start_url: '/?jouer' });
  const sizes = (manifest!.icons as { sizes: string; purpose?: string }[]).map((i) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));

  // Écran d'accueil d'iOS (addendum 0.8 D) : plein écran sous la barre d'état, icône 180 opaque.
  const ios = await page.evaluate(() => ({
    capable: document
      .querySelector('meta[name="apple-mobile-web-app-capable"]')
      ?.getAttribute('content'),
    bar: document
      .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
      ?.getAttribute('content'),
    icon: document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')?.href ?? '',
  }));
  expect(ios).toMatchObject({ capable: 'yes', bar: 'black-translucent' });
  const icon = await page.request.get(ios.icon);
  expect(icon.ok() && icon.headers()['content-type']).toBe('image/png');

  // Le service worker est actif et contrôle la page (tout est en cache, musique comprise).
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
    timeout: 60_000,
  });
  const cached = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      for (const req of await (await caches.open(name)).keys()) urls.push(req.url);
    }
    return urls;
  });
  // Workbox ajoute un paramètre de révision aux fichiers sans empreinte dans le nom.
  expect(cached.some((u) => u.includes('/audio/music/depot.mp3'))).toBe(true);
  expect(cached.some((u) => u.includes('whitePuff00.png'))).toBe(true);
  expect(cached.some((u) => u.includes('/icons/apple-touch-icon.png'))).toBe(true);
  // Addendum 0.3 §4 et 0.5 §3.6 : Three.js, le jeu et la page, tous précachés.
  expect(cached.some((u) => /\/assets\/three-[^/]+\.js$/.test(u))).toBe(true);
  expect(cached.some((u) => /\/assets\/game-[^/]+\.js$/.test(u))).toBe(true);
  expect(cached.some((u) => /\/assets\/index-[^/]+\.js$/.test(u))).toBe(true);

  // Mode avion : le jeu redémarre depuis le cache.
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => window.__tchou?.ready === true, null, { timeout: 60_000 });
  await expect
    .poll(async () => (await page.evaluate(() => window.__tchou!.state())).drawCalls)
    .toBeGreaterThan(5);
  await context.setOffline(false);
  expect(errors).toEqual([]);
});
