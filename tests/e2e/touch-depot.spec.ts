import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { drag, state, tap, voice, waitSim, watchErrors, type Point } from './support';
import type { DepotTouch } from '../../src/depot/DepotLogic';

/**
 * Addendum 0.8, jalon C : le dépôt et l'album au doigt (maquette validée) — plaque glissée,
 * loco touchée, wagon de l'étagère accroché, pot de peinture, dernier wagon décroché, départ ;
 * album : clé, onglet, vignette du juke-box, glissé, flèche, toucher hors de la page.
 */
test.use({ hasTouch: true });

async function open(page: Page, query = ''): Promise<CDPSession> {
  await page.goto(`/?debug&quality=0&controls=touch&seed=7${query}`);
  await page.waitForFunction(() => window.__tchou?.ready === true);
  return page.context().newCDPSession(page);
}

const depot = async (page: Page) => {
  const s = await state(page);
  return { step: s.depotStep, loco: s.depotLoco, album: s.depotAlbum, wagons: s.depotWagons };
};

/** Le point de l'écran (px) d'une loco, d'une case de l'étagère ou d'un véhicule du train. */
async function pointOf(page: Page, target: DepotTouch): Promise<Point> {
  const p = await page.evaluate((t) => window.__tchou!.depotPoint(t), target);
  expect(p, JSON.stringify(target)).not.toBeNull();
  const size = page.viewportSize()!;
  return { x: ((p!.x + 1) / 2) * size.width, y: ((1 - p!.y) / 2) * size.height };
}

async function tapAt(page: Page, p: Point): Promise<void> {
  await page.touchscreen.tap(p.x, p.y);
}

test('un train composé et parti au doigt', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  const cdp = await open(page, '&wagons=cattle');
  const size = page.viewportSize()!;
  expect(await depot(page)).toMatchObject({ step: 0, loco: 0, wagons: 1 });

  // Glisser la plaque d'un pas vers la gauche : la loco de droite (diesel) vient devant.
  const y = size.height * 0.45;
  await drag(cdp, { x: size.width * 0.6, y }, { x: size.width * 0.6 - size.width * 0.15, y });
  await expect.poll(async () => (await depot(page)).loco).toBe(1);
  await waitSim(page, 1);
  // Une loco de côté touchée vient devant ; touchée devant, elle est choisie.
  await tapAt(page, await pointOf(page, { type: 'loco', loco: 'express' }));
  await expect.poll(async () => (await depot(page)).loco).toBe(2);
  await waitSim(page, 1);
  await tapAt(page, await pointOf(page, { type: 'loco', loco: 'express' }));
  await expect.poll(async () => (await depot(page)).step).toBe(1);
  await waitSim(page, 2);

  // Un wagon de l'étagère touché s'accroche ; le pot repeint le dernier, la voix dit la couleur.
  await tapAt(page, await pointOf(page, { type: 'shelf', slot: 2 }));
  await expect.poll(async () => (await depot(page)).wagons).toBe(2);
  const pots = page.getByTestId('touch-pots');
  await expect(pots).toBeVisible();
  await tap(page, pots.locator('[data-pick="paint:sky"]'));
  await expect(pots.locator('.touch-pot.on')).toHaveAttribute('data-color', 'sky');
  expect(await voice(page)).toContain('color_blue');
  // Un 3e wagon, puis le dernier touché se décroche ; un autre wagon touché ne fait rien.
  await tapAt(page, await pointOf(page, { type: 'shelf', slot: 0 }));
  await expect.poll(async () => (await depot(page)).wagons).toBe(3);
  await waitSim(page, 2);
  await tapAt(page, await pointOf(page, { type: 'train', vehicle: 1 }));
  await tapAt(page, await pointOf(page, { type: 'train', vehicle: 3 }));
  await expect.poll(async () => (await depot(page)).wagons).toBe(2);

  // Le jaune : on part ; le train composé est celui de la voie.
  await tap(page, page.locator('.hud-button-y'));
  await expect
    .poll(() => page.evaluate(() => window.__tchou!.screen()), { timeout: 30_000 })
    .toBe('world');
  expect(await page.evaluate(() => window.__tchou!.trainConfig())).toMatchObject({
    loco: 'express',
    wagons: [{ kind: 'cattle' }, { kind: 'logs', color: 'sky' }],
  });
  expect(errors).toEqual([]);
});

test('album au doigt : clé, onglet, juke-box, glissé, flèche, hors de la page', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(
      'petit-train.save',
      JSON.stringify({ schemaVersion: 6, progress: { heardMusic: ['forest_day'] } }),
    );
  });
  const cdp = await open(page);
  const size = page.viewportSize()!;
  const albumPage = async () => (await depot(page)).album;
  const album = page.getByTestId('sticker-album');

  await tap(page, page.getByTestId('hud-album-key'));
  await expect.poll(albumPage).toBe(0);
  await tap(page, album.locator('[data-pick="page:music"]'));
  await expect.poll(albumPage).toBe(4);
  // Une vignette entendue touchée est jouée ; une silhouette ne fait rien.
  await tap(page, album.locator('[data-pick="tile:city_night"]'));
  await tap(page, album.locator('[data-pick="tile:forest_day"]'));
  await expect.poll(() => page.evaluate(() => window.__tchou!.music())).toBe('forest_day');
  await expect(album.locator('.jukebox-tile.selected')).toHaveAttribute('data-track', 'forest_day');

  // Glisser le livre vers la gauche : une seule page, même pour un long glissé.
  const book = (await album.locator('.sticker-book').boundingBox())!;
  const mid = { x: book.x + book.width * 0.7, y: book.y + book.height * 0.5 };
  await drag(cdp, mid, { x: mid.x - size.width * 0.4, y: mid.y });
  await expect.poll(albumPage).toBe(0);
  await tap(page, album.locator('.sticker-turn[data-dir="next"]'));
  await expect.poll(albumPage).toBe(1);

  // Hors de la page, il se ferme ; rouvert (à la première page), le rouge le ferme aussi.
  await page.touchscreen.tap(size.width * 0.03, size.height * 0.5);
  await expect.poll(albumPage).toBe(-1);
  await tap(page, page.getByTestId('hud-album-key'));
  await expect.poll(albumPage).toBe(0);
  await tap(page, page.locator('.hud-button-b'));
  await expect.poll(albumPage).toBe(-1);
  expect(errors).toEqual([]);
});
