import { expect, test, type Page } from '@playwright/test';
import {
  holdPad,
  installFakePad,
  PAD,
  releasePad,
  tapPad,
  waitSim,
  watchErrors,
  XBOX_PAD,
} from './support';

/**
 * Photo-souvenir (addendum 0.2 §8) : une touche du copilote prend la photo (pavé 9, Select de
 * la manette 2, pastille 📷) ; 3 s au moins entre deux photos ; flash et vignette pour l'enfant ;
 * sans copilote, pas de photo. L'album du menu parent : `photo-album.spec.ts`.
 */
const photos = (page: Page) => page.evaluate(() => window.__tchou!.photos());

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/?debug&seed=11&quality=0&nodepot&${query}`);
  await page.waitForFunction(() => window.__tchou?.ready === true);
}

test('pavé 9 : une photo encadrée, gardée ; une seconde photo attend 3 s', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  // Temps ralenti : les attentes du test restent bien sous les 3 s de recharge.
  await open(page, 'copilot=keyboard&timescale=0.5');
  const slot = page.locator('.copilot-slot[data-action="COPILOT_PHOTO"]');
  await expect(slot).toBeVisible();
  await page.keyboard.press('Numpad9');
  await expect.poll(async () => (await photos(page)).taken).toBe(1);
  // Un second appui tout de suite (après l'anti-martèlement) : refusé, la pastille recharge.
  await waitSim(page, 0.4);
  await page.keyboard.press('Numpad9');
  await waitSim(page, 0.2);
  expect((await photos(page)).taken).toBe(1);
  await expect(slot).toHaveClass(/charging/);
  // Pour l'enfant : le flash, et la vignette qui file vers la pastille 📷.
  await expect(page.locator('.photo-flash')).toHaveClass(/on/);
  await expect.poll(async () => (await photos(page)).stored).toBe(1);
  expect((await photos(page)).persistent).toBe(true);
  await waitSim(page, 3);
  await page.keyboard.press('Numpad9');
  await expect.poll(async () => (await photos(page)).stored).toBe(2);
  expect(errors).toEqual([]);
});

test('manette 2 : Select prend la photo au relâchement, pas avec Start (menu parent)', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await installFakePad(page, XBOX_PAD, XBOX_PAD);
  await open(page, 'copilot=pad2&timescale=2');
  await tapPad(page, PAD.A, 0);
  await tapPad(page, PAD.LB, 1);
  await expect.poll(() => page.evaluate(() => window.__tchou!.copilot().p2Pad)).toBe(1);
  // Select + Start relâchés avant 3 s : ni photo ni menu.
  await holdPad(page, PAD.VIEW, 1);
  await holdPad(page, PAD.MENU, 1);
  await waitSim(page, 0.3);
  await releasePad(page, PAD.MENU, 1);
  await releasePad(page, PAD.VIEW, 1);
  await waitSim(page, 0.3);
  expect((await photos(page)).taken).toBe(0);
  await tapPad(page, PAD.VIEW, 1);
  await expect.poll(async () => (await photos(page)).taken).toBe(1);
  // Badge de Select : une silhouette, pas de lettres.
  await expect(
    page.locator('.copilot-slot[data-action="COPILOT_PHOTO"] .copilot-key svg'),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('pastille 📷 cliquée (pavé + souris) ; copilote désactivé : pas de photo', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await open(page, 'copilot=keyboard&timescale=2');
  await page.locator('.copilot-slot[data-action="COPILOT_PHOTO"]').click();
  await expect.poll(async () => (await photos(page)).taken).toBe(1);
  await open(page, 'copilot=off&timescale=2');
  await page.keyboard.press('Numpad9');
  await waitSim(page, 0.5);
  expect((await photos(page)).taken).toBe(0);
  await expect(page.getByTestId('copilot-hud')).toBeHidden();
});
