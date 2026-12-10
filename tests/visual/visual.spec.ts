import { expect, test } from '@playwright/test';
import { VISUAL_SCENES } from './scenes';

// Référence visuelle (addendum 0.1.1 §A3) : `npm run visual:check` ; régénérer seulement sur
// décision explicite (`npm run visual:update`, justifiée dans le commit).
for (const scene of VISUAL_SCENES) {
  test(scene.name, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`/?${scene.params}`);
    await page.waitForFunction(
      () => window.__tchou?.ready === true || window.__gallery !== undefined,
      null,
      { timeout: 120_000 },
    );
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`${scene.name}.png`);
    expect(errors).toEqual([]);
  });
}
