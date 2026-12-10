import { expect, test, type Page } from '@playwright/test';
import { openGame, state, watchErrors } from './support';

const stickers = (page: Page) => page.evaluate(() => window.__tchou!.stickers());

/**
 * La mer (addendum 0.4, jalon C) : on peut y partir (`?biome=sea`), le train roule d'île en île
 * et passe sur un pont de mer, dont il gagne l'autocollant (avec celui de la mer).
 */
test('mer : le train roule et passe sur un pont de mer', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openGame(page, 'seed=7&nodepot&quality=0&biome=sea&time=100&autodrive&timescale=4');
  const before = (await state(page)).frontS!;
  await expect
    .poll(async () => (await stickers(page)).includes('seaBridge'), {
      timeout: 100_000,
      intervals: [500],
    })
    .toBe(true);
  expect(await stickers(page)).toContain('sea');
  const s = await state(page);
  expect(s.frontS!).toBeGreaterThan(before + 5);
  expect(s.drawCalls!).toBeLessThan(250);
  expect(errors).toEqual([]);
});

/**
 * Les dauphins (addendum 0.4, jalon D) : `?event=dolphins` fait venir le banc 3 s après le
 * départ ; il saute, par-dessus le pont aussi, et le train gagne l'autocollant du dauphin. Jamais
 * un dauphin visible sur une île (retour de test).
 */
test('mer : ?event=dolphins, le banc arrive, saute, et saute par-dessus le pont', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openGame(page, 'seed=7&nodepot&quality=0&biome=sea&time=100&event=dolphins&autodrive');
  await expect
    .poll(async () => (await state(page)).dolphins ?? 0, { timeout: 60_000, intervals: [500] })
    .toBeGreaterThanOrEqual(3);
  await expect
    .poll(async () => (await state(page)).dolphinJumps ?? 0, { timeout: 60_000, intervals: [500] })
    .toBeGreaterThanOrEqual(3);
  await expect
    .poll(async () => (await state(page)).dolphinLeaps ?? 0, { timeout: 60_000, intervals: [500] })
    .toBeGreaterThanOrEqual(1);
  expect((await state(page)).dolphinsAground).toBe(0);
  expect(await stickers(page)).toContain('dolphin');
  expect((await state(page)).drawCalls!).toBeLessThan(250);
  expect(errors).toEqual([]);
});
