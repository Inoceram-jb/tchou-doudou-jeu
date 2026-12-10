import { expect, test, type Page } from '@playwright/test';
import { watchErrors } from './support';

/** Clic au point (coordonnées normalisées −1 à 1) de l'écran. */
async function clickAt(page: Page, p: { x: number; y: number }): Promise<void> {
  const size = page.viewportSize()!;
  await page.mouse.click(((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height);
}

/**
 * Addendum 0.4.1, B2 : le copilote touche aussi ce qui passe. Une montgolfière visée à la
 * souris fait boing (comme un objet du décor), sans erreur.
 */
test('le copilote touche une montgolfière : boing', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=11&quality=0&nodepot&autodrive&copilot=keyboard&event=balloon');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  let target: { x: number; y: number } | null = null;
  await expect
    .poll(
      async () => {
        target = await page.evaluate(() => window.__tchou!.screenTarget('balloon'));
        return target !== null;
      },
      { timeout: 60_000, intervals: [250] },
    )
    .toBe(true);
  await clickAt(page, target!);
  await expect
    .poll(() => page.evaluate(() => [...window.__tchou!.touches]))
    .toContain('object');
  expect(errors).toEqual([]);
});
