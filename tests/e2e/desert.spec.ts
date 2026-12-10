import { expect, test } from '@playwright/test';
import { openGame, state, watchErrors } from './support';

/**
 * Le désert (addendum 0.4, jalon B) : on peut y partir (`?biome=desert`), le train roule, et
 * la caravane de chameaux (le troupeau du biome) passe devant lui.
 */
test('désert : le train roule et la caravane de chameaux passe', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openGame(page, 'seed=7&nodepot&quality=0&biome=desert&time=100&event=herd&autodrive');
  const before = (await state(page)).frontS!;
  await expect
    .poll(async () => (await state(page)).herd!, { timeout: 90_000, intervals: [250] })
    .toBe(1);
  // Six chameaux en file, en plus de ceux qui vivent là. (Des moutons peuvent paître sur la
  // branche vers la campagne, près du premier aiguillage.)
  await expect
    .poll(async () => (await state(page))['shown:camel'] ?? 0, { timeout: 30_000 })
    .toBeGreaterThanOrEqual(6);
  const s = await state(page);
  expect(s.frontS!).toBeGreaterThan(before + 5);
  expect(s.drawCalls!).toBeLessThan(250);
  expect(errors).toEqual([]);
});
