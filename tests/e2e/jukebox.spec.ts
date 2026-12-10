import { expect, test, type Page } from '@playwright/test';
import { installFakePad, PAD, state, tapPad, watchErrors } from './support';

/**
 * Juke-box (addendum 0.6 §5 quinquies) : dernière page de l'album du dépôt. Les musiques déjà
 * entendues en couleur, les autres grisées ; les flèches parcourent la grille (←/→ en sortent
 * par les bords), A joue une musique entendue ; album refermé, la musique du dépôt revient.
 */
const albumPage = async (page: Page) => (await state(page)).depotAlbum;
const music = (page: Page) => page.evaluate(() => window.__tchou!.music());

test('au dépôt, à la manette : la grille du juke-box aux flèches, A joue, B rend le dépôt', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await installFakePad(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(
      'petit-train.save',
      JSON.stringify({ schemaVersion: 5, progress: { heardMusic: ['forest_day', 'sea_night'] } }),
    );
  });
  await page.goto('/?debug&seed=7&quality=0');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await expect.poll(() => music(page)).toBe('depot');

  const album = page.getByTestId('sticker-album');
  const tiles = album.locator('.jukebox-tile');
  await tapPad(page, PAD.MENU);
  await expect.poll(() => albumPage(page)).toBe(0);
  await tapPad(page, PAD.DPAD_LEFT);
  await expect.poll(() => albumPage(page)).toBe(4);
  await expect(tiles).toHaveCount(16);
  await expect(album.locator('.jukebox-tile.heard')).toHaveCount(2);
  // Entrée par la droite, sur la rangée de la première musique entendue (la forêt).
  const selected = album.locator('.jukebox-tile.selected');
  await expect(selected).toHaveAttribute('data-track', 'forest_night');
  // La nuit en forêt n'est pas entendue : A ne fait rien.
  await tapPad(page, PAD.A);
  expect(await music(page)).toBe('depot');

  // Les flèches parcourent la grille : ↓ ↓ jusqu'à la mer la nuit ; A la joue (la note danse).
  await tapPad(page, PAD.DPAD_DOWN);
  await tapPad(page, PAD.DPAD_DOWN);
  await expect(selected).toHaveAttribute('data-track', 'sea_night');
  await tapPad(page, PAD.A);
  await expect.poll(() => music(page)).toBe('sea_night');
  await expect(album.locator('.jukebox-tile.playing')).toHaveAttribute('data-track', 'sea_night');
  await tapPad(page, PAD.DPAD_LEFT);
  await expect(selected).toHaveAttribute('data-track', 'sea_day');
  expect(await albumPage(page)).toBe(4);
  // → depuis la colonne de droite : la page des animaux (la musique choisie continue).
  await tapPad(page, PAD.DPAD_RIGHT);
  await tapPad(page, PAD.DPAD_RIGHT);
  await expect.poll(() => albumPage(page)).toBe(0);
  expect(await music(page)).toBe('sea_night');

  // B referme l'album : la musique du dépôt revient ; on est toujours à l'étape loco.
  await tapPad(page, PAD.B);
  await expect.poll(() => albumPage(page)).toBe(-1);
  await expect.poll(() => music(page)).toBe('depot');
  expect((await state(page)).depotStep).toBe(0);
  expect(errors).toEqual([]);
});
