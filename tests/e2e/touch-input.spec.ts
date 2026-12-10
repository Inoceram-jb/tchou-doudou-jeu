import { expect, test, type Locator, type Page } from '@playwright/test';
import { state, waitSim, watchErrors } from './support';

/** Addendum 0.8, jalon A : le doigt, appareil de J1 (Chromium en émulation tactile). */
test.use({ hasTouch: true });

/** Un doigt posé puis levé au centre de l'élément (vrais événements tactiles). */
async function tap(page: Page, el: Locator): Promise<void> {
  const box = (await el.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

/** Un doigt au point (coordonnées normalisées −1 à 1) de l'écran. */
async function tapAt(page: Page, p: { x: number; y: number }): Promise<void> {
  const size = page.viewportSize()!;
  await page.touchscreen.tap(((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height);
}

const touchActions = (page: Page) =>
  page.evaluate(() =>
    window.__tchou!.actions.filter((e) => e.device === 'touch').map((e) => `${e.slot} ${e.action}`),
  );

test('au doigt : le gros A démarre, X siffle ; le copilote se tait', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=7&quality=0&nodepot&controls=touch&copilot=keyboard');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await expect(page.locator('#hud')).toHaveClass(/touch-mode/);
  await expect(page.getByTestId('copilot-hud')).toBeHidden();
  await tap(page, page.locator('.hud-start-a'));
  await expect.poll(async () => (await state(page)).notch).toBe(1);
  await tap(page, page.locator('.hud-button-x'));
  await expect.poll(() => touchActions(page)).toEqual(['P1 ACCELERATE', 'P1 WHISTLE']);
  expect(errors).toEqual([]);
});

test('bascule : un toucher passe en tactile, le clavier en classique', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=7&quality=0&nodepot');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  const hud = page.locator('#hud');
  await page.keyboard.press('KeyH');
  await expect(hud).not.toHaveClass(/touch-mode/);
  await tapAt(page, { x: 0, y: 0.6 });
  await expect(hud).toHaveClass(/touch-mode/);
  await page.keyboard.press('KeyH');
  await expect(hud).not.toHaveClass(/touch-mode/);
  expect(errors).toEqual([]);
});

test('le doigt touche le monde : le train fait boing', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=7&quality=0&nodepot&controls=touch');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  let target: { x: number; y: number } | null = null;
  await expect
    .poll(
      async () => {
        target = await page.evaluate(() => window.__tchou!.screenTarget('train'));
        return target !== null;
      },
      { timeout: 30_000 },
    )
    .toBe(true);
  await tapAt(page, target!);
  await expect.poll(() => page.evaluate(() => [...window.__tchou!.touches])).toContain('train');
  expect(errors).toEqual([]);
});

test('en portrait : le voile, et le train s’arrête ; en paysage, il repart', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=7&quality=0&nodepot&controls=touch');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await tap(page, page.locator('.hud-start-a'));
  await expect.poll(async () => (await state(page)).speed).toBeGreaterThan(0);
  await page.setViewportSize({ width: 450, height: 800 });
  await expect(page.getByTestId('touch-portrait')).toBeVisible();
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBe(0);
  await page.setViewportSize({ width: 800, height: 450 });
  await expect(page.getByTestId('touch-portrait')).toBeHidden();
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test.describe('tablette', () => {
  test.use({ isMobile: true });

  test('commandes classiques, sans manette : le coin ouvre quand même l’addition', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto('/?debug&seed=7&quality=0&nodepot&controls=classic');
    await page.waitForFunction(() => window.__tchou?.ready === true);
    await expect(page.locator('#hud')).not.toHaveClass(/touch-mode/);
    const corner = (await page.getByTestId('touch-corner').boundingBox())!;
    const at = { x: corner.x + corner.width / 2, y: corner.y + corner.height / 2 };
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await waitSim(page, 3.5);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.getByTestId('parent-gate')).toBeVisible();
    await expect(page.getByTestId('gate-keys')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test('le coin maintenu 3 s ouvre l’addition, pas avant', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=7&quality=0&nodepot&controls=touch');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  const corner = (await page.getByTestId('touch-corner').boundingBox())!;
  const at = { x: corner.x + corner.width / 2, y: corner.y + corner.height / 2 };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  await waitSim(page, 1.5);
  await expect(page.getByTestId('parent-gate')).toBeHidden();
  await waitSim(page, 2);
  await expect(page.getByTestId('parent-gate')).toBeVisible();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect(errors).toEqual([]);
});
