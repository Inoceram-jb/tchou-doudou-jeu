import { expect, test, type Page } from '@playwright/test';
import {
  holdPad,
  installFakePad,
  PAD,
  releasePad,
  setPadConnected,
  watchErrors,
} from './support';

async function openGame(page: Page): Promise<void> {
  await page.goto('/?debug&seed=42&nodepot');
  await page.waitForFunction(() => window.__tchou?.ready === true);
}

const overlay = (page: Page) => page.getByTestId('debug-overlay');

test('la page charge sans erreur console et le canvas est rendu', async ({ page }) => {
  const errors = watchErrors(page);
  await openGame(page);
  const colors = await page.evaluate(() => window.__tchou?.sampleDistinctColors() ?? 0);
  expect(colors).toBeGreaterThan(3);
  expect(await page.evaluate(() => window.__tchou?.seed)).toBe(42);
  await expect(overlay(page)).toContainText('seed 42');
  expect(errors).toEqual([]);
});

test('sans ?debug, l’overlay est masqué au départ, même en dev ; ² l’affiche', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?seed=42&nodepot');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await expect(overlay(page)).toBeHidden();
  await page.keyboard.press('Backquote');
  await expect(overlay(page)).toContainText('seed 42');
  expect(errors).toEqual([]);
});

test('↑ fait partir le train (le gros A de démarrage disparaît)', async ({ page }) => {
  const errors = watchErrors(page);
  await openGame(page);
  await expect(page.getByTestId('hud-start')).toBeVisible();
  const before = await page.evaluate(() => window.__tchou!.state().frontS!);
  await page.keyboard.press('ArrowUp');
  await expect
    .poll(async () => page.evaluate(() => window.__tchou!.state().frontS!), { timeout: 30_000 })
    .toBeGreaterThan(before + 1);
  expect(await page.evaluate(() => window.__tchou!.state().notch)).toBe(1);
  await expect(page.locator('.hud.show-start')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('les touches clavier apparaissent comme actions dans l’overlay', async ({ page }) => {
  const errors = watchErrors(page);
  await openGame(page);
  await page.keyboard.press('ArrowUp');
  await expect(overlay(page)).toContainText('P1 keyboard ACCELERATE (press)');
  await page.keyboard.press('Space');
  await expect(overlay(page)).toContainText('WHISTLE (press)');
  expect(errors).toEqual([]);
});

const frontS = (page: Page) => page.evaluate(() => window.__tchou!.state().frontS!);

test('une manette qui appuie sur A devient J1 et ses boutons deviennent des actions', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await installFakePad(page);
  await openGame(page);

  await expect(overlay(page)).toContainText('J1 : non attribuée');
  await holdPad(page, PAD.A);
  await expect(overlay(page)).toContainText('manette 0 attribuée → P1');
  await expect(overlay(page)).toContainText('P1 pad0     ACCELERATE (press)');
  await releasePad(page, PAD.A);
  await holdPad(page, PAD.X);
  await expect(overlay(page)).toContainText('P1 pad0     WHISTLE (press)');
  expect(errors).toEqual([]);
});

test('manette J1 débranchée : le train s’arrête en douceur, puis le clavier reprend la main', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await installFakePad(page);
  await openGame(page);
  await holdPad(page, PAD.A); // J1 + premier cran
  await expect(overlay(page)).toContainText('manette 0 attribuée → P1');
  await releasePad(page, PAD.A);

  await setPadConnected(page, false);
  await expect(overlay(page)).toContainText('manette 0 PERDUE');
  await expect(page.locator('.hud.pad-lost')).toHaveCount(1);
  await expect
    .poll(() => page.evaluate(() => window.__tchou!.state().speed!), { timeout: 30_000 })
    .toBe(0);

  // Le clavier (J1 de secours) doit pouvoir repartir sans attendre la manette.
  const stopped = await frontS(page);
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => frontS(page), { timeout: 30_000 }).toBeGreaterThan(stopped + 1);
  await expect(page.locator('.hud.pad-lost')).toHaveCount(0);

  // La manette revenue reprend J1 sans appui.
  await expect(overlay(page)).toContainText('J1 : non attribuée');
  await setPadConnected(page, true);
  await expect(overlay(page)).toContainText('J1 : 0');
  expect(errors).toEqual([]);
});
