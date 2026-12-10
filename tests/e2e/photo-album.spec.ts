import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openParentMenu, watchErrors } from './support';

/**
 * Album des photos-souvenirs (addendum 0.2 §8) : le menu parent montre les photos du copilote,
 * les télécharge (`<a download>`) et les supprime ; IndexedDB les garde après F5.
 */
const stored = (page: Page) => page.evaluate(() => window.__tchou!.photos().stored);

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__tchou?.ready === true);
}

async function openAlbum(page: Page): Promise<void> {
  await openParentMenu(page);
  await page.getByTestId('parent-photos').click();
  await expect(page.getByTestId('photo-album')).toBeVisible();
}

test('menu parent : vignette, téléchargement, suppression ; la photo tient après F5', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=11&quality=0&nodepot&timescale=2&copilot=keyboard');
  await ready(page);
  // Pas encore de photo : l'album le dit, Échap le ferme (le menu reste ouvert).
  await openAlbum(page);
  await expect(page.getByTestId('photo-empty')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('photo-album')).toBeHidden();
  await expect(page.getByTestId('parent-menu')).toBeVisible();
  await page.getByTestId('parent-close').click();

  await page.keyboard.press('Numpad9');
  await expect.poll(() => stored(page)).toBe(1);
  await page.reload();
  await ready(page);
  await expect.poll(() => stored(page)).toBe(1);

  await openAlbum(page);
  const card = page.getByTestId('photo-card');
  await expect(card).toHaveCount(1);
  await expect
    .poll(() => card.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('photo-download').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^tchou-doudou-\d{4}-\d{2}-\d{2}-\d{6}\.jpg$/);
  const bytes = readFileSync(await download.path());
  // Un JPEG (marqueur SOI).
  expect([bytes[0], bytes[1]]).toEqual([0xff, 0xd8]);

  // Supprimer : le premier appui demande confirmation, le second supprime.
  await page.getByTestId('photo-remove').click();
  await expect(page.getByTestId('photo-remove')).toHaveText('Vraiment supprimer ?');
  await expect(card).toHaveCount(1);
  await page.getByTestId('photo-remove').click();
  await expect(page.getByTestId('photo-empty')).toBeVisible();
  expect(await stored(page)).toBe(0);
  await page.getByTestId('photo-back').click();
  await expect(page.getByTestId('parent-photos')).toBeFocused();
  expect(errors).toEqual([]);
});
