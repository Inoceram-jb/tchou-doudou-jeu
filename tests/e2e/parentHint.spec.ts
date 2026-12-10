import { expect, test } from '@playwright/test';
import { openParentMenu, waitSim, watchErrors } from './support';

/**
 * Rappel « Ctrl + P » pour l'adulte (addendum 0.4.1 A3) : à la remise dès le lancement jusqu'au
 * premier départ du train, sur l'écran verrouillé tant qu'il dure ; jamais sous le menu parent.
 */
const hint = (page: import('@playwright/test').Page) => page.getByTestId('parent-hint');
const sessionState = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.__tchou!.sessionState());
const shot = process.env.PARENT_HINT_SHOTS;

test('à la remise : visible au lancement, masqué sous le menu, puis plus après le départ', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=5&quality=0');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await expect(hint(page)).toBeVisible();
  await expect(hint(page)).toContainText('Ctrl + P');
  await expect(hint(page).locator('[data-symbol="⧉"]')).toHaveCount(1);
  await expect(hint(page).locator('[data-symbol="☰"]')).toHaveCount(1);
  if (shot) await page.screenshot({ path: `${shot}/hint-depot.png` });
  await openParentMenu(page);
  await expect(hint(page)).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(hint(page)).toBeVisible();
  // A choisit la loco, C (Y) part sur la voie.
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('KeyC');
  await expect.poll(() => sessionState(page), { timeout: 20_000 }).toBe('PLAYING');
  await expect(hint(page)).toBeHidden();
  // De retour à la remise : plus de rappel.
  await page.keyboard.press('Enter');
  await expect.poll(() => sessionState(page), { timeout: 20_000 }).toBe('DEPOT');
  await waitSim(page, 0.5);
  await expect(hint(page)).toBeHidden();
  expect(errors).toEqual([]);
});

test('verrouillé (F5) : visible dès le départ, jusqu’à la levée du verrou', async ({ page }) => {
  const errors = watchErrors(page);
  const now = new Date(2026, 10, 9, 20, 0).getTime();
  await page.clock.install({ time: now });
  await page.addInitScript((since) => {
    localStorage.setItem(
      'petit-train.save',
      JSON.stringify({ session: { state: 'locked', since }, settings: { autoUnlock: 'never' } }),
    );
  }, now - 60_000);
  await page.goto('/?debug&seed=5&quality=0');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  expect(await sessionState(page)).toBe('LOCKED');
  await expect(hint(page)).toBeVisible();
  if (shot) await page.screenshot({ path: `${shot}/hint-locked.png` });
  await openParentMenu(page);
  await expect(hint(page)).toBeHidden();
  await page.keyboard.press('Escape');
  expect(await sessionState(page)).toBe('FINAL');
  await waitSim(page, 0.5);
  await expect(hint(page)).toBeHidden();
  expect(errors).toEqual([]);
});
