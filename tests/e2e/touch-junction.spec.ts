import { expect, test, type Locator, type Page } from '@playwright/test';
import { state, watchErrors } from './support';

/** Addendum 0.8, jalon B : l'aiguillage au doigt (Chromium en émulation tactile). */
test.use({ hasTouch: true });

async function tap(page: Page, el: Locator): Promise<void> {
  const box = (await el.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

test('aiguillage au doigt : la flèche touchée choisit la branche', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await page.goto('/?debug&quality=0&nodepot&controls=touch&seed=4242&timescale=2');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await tap(page, page.locator('.lever-notch[data-notch="2"]'));
  await expect(page.locator('.hud.show-junction')).toHaveCount(1, { timeout: 60_000 });
  await expect(page.locator('.junction-arrow[data-side="left"].selected')).toHaveCount(1);
  await tap(page, page.locator('.junction-arrow[data-side="right"]'));
  await expect(page.locator('.junction-arrow[data-side="right"].selected')).toHaveCount(1);
  await expect.poll(async () => (await state(page)).lastChoice, { timeout: 30_000 }).toBe(1);
  expect(errors).toEqual([]);
});
