import { expect, test, type Page } from '@playwright/test';
import { album, openGame, openParentMenu, waitSim, watchErrors } from './support';

/**
 * Le jeu sans prénom (addendum 0.9 §3.3) : une nouvelle partie démarre sans prénom, l'album
 * vise l'alphabet, aucune gare ne porte de prénom ; le parent peut effacer un prénom.
 */
const open = (page: Page, query: string) => openGame(page, `seed=7&quality=0&nodepot&${query}`);

const signs = (page: Page) => page.evaluate(() => window.__tchou!.stations());

const savedName = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem('petit-train.save') ?? '{}').settings?.playerName,
  );

test('nouvelle partie : l’alphabet dans l’album, des gares à lettre seulement', async ({ page }) => {
  const errors = watchErrors(page);
  // Qu'aucune gare ne soit au prénom, sur bien des graines : tests/unit/edu/eduStations.test.ts.
  await open(page, 'autodrive&timescale=4');
  expect((await album(page)).name).toEqual([]);
  await expect(page.locator('.album-name .album-slot')).toHaveCount(0);
  await expect(page.locator('.album-rest .album-slot')).toHaveCount(26);
  await waitSim(page, 30);
  const live = await signs(page);
  expect(live.length).toBeGreaterThan(0);
  for (const s of live) expect(s.name).toBe('');
  expect(errors).toEqual([]);
});

test('menu parent : un prénom effacé ramène au jeu sans prénom', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, '');
  await openParentMenu(page);
  await page.getByTestId('parent-name').fill('Léa');
  await page.getByTestId('parent-ok').click();
  await expect.poll(() => savedName(page)).toBe('Léa');
  expect((await album(page)).name.join('')).toBe('LEA');

  await openParentMenu(page);
  await page.getByTestId('parent-name').fill('   ');
  await page.getByTestId('parent-ok').click();
  await expect(page.getByTestId('parent-menu')).toBeHidden();
  await expect.poll(() => savedName(page)).toBe('');
  expect((await album(page)).name).toEqual([]);
  await expect(page.locator('.album-rest .album-slot')).toHaveCount(26);
  expect(errors).toEqual([]);
});
