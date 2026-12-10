import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import { gateSum, waitSim, watchErrors } from './support';

/**
 * Addendum 0.8, jalon C : le menu parent au doigt — coin maintenu 3 s, addition sur le pavé de
 * chiffres (sans le clavier du système), réglage « Commandes », pas de panneau des touches,
 * carte qui défile sur un téléphone en paysage, état de la sauvegarde.
 */
test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });

async function tap(page: Page, el: Locator): Promise<void> {
  const box = (await el.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

/** Le coin du parent maintenu 3 s au doigt : l'addition s'ouvre. */
async function holdCorner(page: Page, cdp: CDPSession): Promise<void> {
  const corner = (await page.getByTestId('touch-corner').boundingBox())!;
  const at = { x: corner.x + corner.width / 2, y: corner.y + corner.height / 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  await waitSim(page, 3.5);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.getByTestId('parent-gate')).toBeVisible();
}

test('addition résolue au doigt, puis le menu : commandes, sans touches, il défile', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=7&quality=0&nodepot&controls=touch');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  const cdp = await page.context().newCDPSession(page);
  await holdCorner(page, cdp);

  // Le pavé de chiffres : le champ ne prend pas le focus (pas de clavier du système).
  const keys = page.getByTestId('gate-keys');
  const answer = page.getByTestId('gate-answer');
  await expect(keys).toBeVisible();
  await expect(answer).not.toBeFocused();
  const sum = String(await gateSum(page));
  await tap(page, keys.locator('[data-key="9"]'));
  await tap(page, keys.locator('[data-key="back"]'));
  for (const digit of sum) await tap(page, keys.locator(`[data-key="${digit}"]`));
  await expect(answer).toHaveValue(sum);
  await tap(page, page.getByTestId('gate-ok'));

  const menu = page.getByTestId('parent-menu');
  await expect(menu).toBeVisible();
  // Recette : le prénom ne prend pas le focus (le clavier du système couvrait le menu).
  await expect(page.getByTestId('parent-name')).not.toBeFocused();
  await expect(page.getByTestId('parent-bindings')).toBeHidden();
  await expect(page.getByTestId('parent-storage')).toContainText('Sauvegarde');
  // La carte défile au doigt (téléphone en paysage).
  const card = menu.locator('.parent-card');
  const box = (await card.boundingBox())!;
  const x = box.x + box.width / 2;
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y: box.y + box.height * 0.8 }],
  });
  for (let i = 1; i <= 5; i++) {
    const y = box.y + box.height * (0.8 - 0.12 * i);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => card.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);

  // « Commandes » : manette ou clavier, gardé ; les commandes au doigt disparaissent.
  const controls = page.getByTestId('parent-controls');
  await expect(controls).toHaveValue('touch');
  await controls.selectOption('classic');
  await expect(page.locator('.touch-mode')).toHaveCount(0);
  const savedControls = async () => {
    const saved = await page.evaluate(() => localStorage.getItem('petit-train.save'));
    return (JSON.parse(saved ?? '{}') as { settings?: { controls?: string } }).settings?.controls;
  };
  await expect.poll(savedControls).toBe('classic');
  expect(errors).toEqual([]);
});

test('écran du soir au doigt : le rappel, lisible, montre le coin ; la grande personne à droite', async ({
  page,
}) => {
  const errors = watchErrors(page);
  const now = new Date(2026, 11, 6, 20, 0).getTime();
  await page.clock.install({ time: now });
  await page.addInitScript((since) => {
    localStorage.setItem(
      'petit-train.save',
      JSON.stringify({ session: { state: 'locked', since }, settings: { autoUnlock: 'never' } }),
    );
  }, now - 60_000);
  await page.goto('/?debug&seed=5&quality=0&controls=touch');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  const hint = page.getByTestId('parent-hint');
  await expect(hint).toBeVisible();
  await expect(hint).toContainText('appuyer 3 s ici');
  const fontPx = await hint.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(fontPx).toBeGreaterThanOrEqual(14);
  // Contre le repère du coin, en haut à gauche ; la grande personne, plus loin à droite.
  const corner = (await page.getByTestId('touch-corner').boundingBox())!;
  const box = (await hint.boundingBox())!;
  expect(box.x).toBeLessThan(corner.x + corner.width);
  expect(box.y).toBeLessThan(corner.y + corner.height / 2);
  const adult = (await page.getByTestId('session-adult').boundingBox())!;
  expect(adult.x).toBeGreaterThan(box.x + box.width);
  expect(adult.x).toBeGreaterThan(844 / 2);
  expect(errors).toEqual([]);
});
