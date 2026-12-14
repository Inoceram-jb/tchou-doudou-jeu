import { expect, test } from '@playwright/test';
import { openGame, watchErrors } from './support';

/**
 * Addendum 1.0.2 A : le haut-parleur « son coupé ». Le Chromium de Playwright se déclare déjà
 * activé (`hasBeenActive`) : on simule une page ouverte sans clic, qui ne s'active qu'au premier
 * geste (écouteur posé avant ceux du jeu, en capture).
 */
test('sans geste, le haut-parleur barré ; un toucher dessus rend le son', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    const activation = { hasBeenActive: false, isActive: false };
    Object.defineProperty(navigator, 'userActivation', { get: () => activation });
    for (const type of ['pointerdown', 'pointerup', 'keydown', 'click', 'touchend']) {
      window.addEventListener(type, () => (activation.hasBeenActive = true), { capture: true });
    }
  });
  await openGame(page, 'seed=7&quality=0&nodepot');
  const hud = page.locator('.hud');
  await expect(hud).toHaveClass(/sound-locked/);
  const button = page.getByTestId('hud-sound');
  await expect(button).toBeVisible();
  await button.click({ force: true }); // il « respire » (animation) : jamais stable
  await expect(hud).not.toHaveClass(/sound-locked/);
  await expect(button).toBeHidden();
  expect(errors).toEqual([]);
});
