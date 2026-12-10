import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import { state, watchErrors } from './support';

/** Addendum 0.8, jalon B : les commandes de conduite au doigt (Chromium en émulation tactile). */
test.use({ hasTouch: true });

type Point = { x: number; y: number };

async function centerOf(el: Locator): Promise<Point> {
  const box = (await el.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function tap(page: Page, el: Locator): Promise<void> {
  const p = await centerOf(el);
  await page.touchscreen.tap(p.x, p.y);
}

const notch = (page: Page, n: number) => page.locator(`.lever-notch[data-notch="${n}"]`);
const trainNotch = async (page: Page) => (await state(page)).notch;
const touchActions = (page: Page) =>
  page.evaluate(() =>
    window.__tchou!.actions.filter((e) => e.device === 'touch').map((e) => e.action),
  );

async function open(page: Page): Promise<CDPSession> {
  await page.goto('/?debug&quality=0&nodepot&controls=touch&seed=7');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  return page.context().newCDPSession(page);
}

/** Un doigt posé en `from`, glissé jusqu'à `to` (en quelques pas), puis levé. */
async function drag(cdp: CDPSession, from: Point, to: Point): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  for (let i = 1; i <= 4; i++) {
    const p = { x: from.x + ((to.x - from.x) * i) / 4, y: from.y + ((to.y - from.y) * i) / 4 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('levier : un cran touché, glissé, puis le recul sous l’arrêt', async ({ page }) => {
  const errors = watchErrors(page);
  const cdp = await open(page);
  const lever = page.getByTestId('touch-lever');
  await tap(page, notch(page, 2));
  await expect(lever).toHaveAttribute('data-shown', '2');
  await expect.poll(() => trainNotch(page), { timeout: 30_000 }).toBe(2);
  await drag(cdp, await centerOf(notch(page, 2)), await centerOf(notch(page, 3)));
  await expect.poll(() => trainNotch(page), { timeout: 30_000 }).toBe(3);
  await drag(cdp, await centerOf(notch(page, 3)), await centerOf(notch(page, 0)));
  await expect(lever).toHaveAttribute('data-shown', '0');
  await expect.poll(() => trainNotch(page), { timeout: 30_000 }).toBe(0);
  await tap(page, notch(page, -1));
  await expect.poll(() => trainNotch(page), { timeout: 30_000 }).toBe(-1);
  await expect(lever).toHaveAttribute('data-shown', '-1');
  expect(errors).toEqual([]);
});

test('dépôt : le bouton n’est là qu’à l’arrêt ; touché, le dépôt s’ouvre', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const depot = page.getByTestId('touch-depot');
  await expect(depot).toBeVisible();
  const where = await centerOf(depot);
  await tap(page, notch(page, 1));
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(0);
  await expect(depot).toBeHidden();
  await page.touchscreen.tap(where.x, where.y);
  await tap(page, notch(page, 0));
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBe(0);
  expect(await touchActions(page)).not.toContain('DEPOT');
  await expect(depot).toBeVisible();
  await tap(page, depot);
  await expect.poll(() => page.evaluate(() => window.__tchou!.screen())).toBe('depot');
  expect(errors).toEqual([]);
});

test('deux doigts à la fois : le levier et le sifflet', async ({ page }) => {
  const errors = watchErrors(page);
  const cdp = await open(page);
  const lever = { ...(await centerOf(notch(page, 3))), id: 0 };
  const whistle = { ...(await centerOf(page.locator('.hud-button-x'))), id: 1 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [lever] });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [lever, whistle],
  });
  await expect.poll(() => touchActions(page)).toContain('WHISTLE');
  await expect.poll(() => trainNotch(page), { timeout: 30_000 }).toBe(3);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect(errors).toEqual([]);
});

test('la notification d’un autocollant se pose à côté du levier, pas dessus', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  // L'autocollant du biome de départ se gagne tout de suite.
  await expect
    .poll(() => page.evaluate(() => window.__tchou!.stickerToast()), { timeout: 30_000 })
    .not.toBeNull();
  const sticker = (await page.getByTestId('sticker-toast').boundingBox())!;
  const lever = (await page.getByTestId('touch-lever').boundingBox())!;
  expect(sticker.x).toBeGreaterThanOrEqual(lever.x + lever.width);
  expect(errors).toEqual([]);
});

test('premier départ au doigt : la main montre le levier, puis se retire', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const hud = page.locator('#hud');
  await expect(hud).not.toHaveClass(/touch-hand-on/);
  await tap(page, page.locator('.hud-start-a'));
  await expect(hud).toHaveClass(/touch-hand-on/);
  await tap(page, notch(page, 2));
  await expect(hud).not.toHaveClass(/touch-hand-on/);
  expect(errors).toEqual([]);
});
