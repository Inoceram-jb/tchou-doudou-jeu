import { expect, test, type Page } from '@playwright/test';
import { holdPad, installFakePad, releasePad, watchErrors } from './support';

/** Manette USB façon Super Nintendo : 12 boutons, croix sur l'axe « hat » 9 (repos à 9/7). */
const SNES_USB = {
  id: 'USB Gamepad (Vendor: 0079 Product: 0011)',
  mapping: '',
  buttons: 12,
  axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 9 / 7],
} as const;

/** Un appui vu par la sonde (affiché en direct), puis relâché et relevé. */
async function press(page: Page, pressed: number[], axes: Record<number, number> = {}) {
  const before = await page.getByTestId('probe-steps').textContent();
  await holdPad(page, { pressed, axes });
  if (pressed.length > 0) await expect(page.locator('[data-testid="probe-buttons"] .on')).toHaveCount(1);
  else await expect(page.getByTestId('probe-axes')).toContainText('-1.000');
  await releasePad(page, { pressed, axes });
  await expect(page.getByTestId('probe-steps')).not.toHaveText(before ?? '');
}

test('la sonde guide, relève une manette non standard et exporte son JSON', async ({ page }) => {
  const errors = watchErrors(page);
  await installFakePad(page, SNES_USB);
  await page.goto('/?scene=padprobe');
  // La manette simulée est exposée dès le chargement : seule branchée, elle est sondée tout de
  // suite (une vraie n'apparaît qu'après un appui ; attente couverte par les unitaires).
  const phase = page.getByTestId('probe-phase');
  await expect(page.getByTestId('probe-instruction')).toContainText('le bouton du bas');

  await press(page, [2]);
  await expect(page.getByTestId('probe-instruction')).toContainText('le bouton de droite');
  for (let i = 0; i < 9; i++) await page.keyboard.press('Escape'); // Jusqu'à la croix.
  await expect(page.getByTestId('probe-instruction')).toContainText('la croix vers le haut');
  await press(page, [], { 9: -1 });
  for (let i = 0; i < 5; i++) await page.keyboard.press('Escape');
  await expect(phase).toHaveAttribute('data-phase', 'done');

  await page.getByTestId('probe-label').fill('SNES USB');
  const download = page.waitForEvent('download');
  await page.getByTestId('probe-export').click();
  expect((await download).suggestedFilename()).toBe('pad-snes-usb.json');
  const fixture = JSON.parse((await page.getByTestId('probe-json').textContent()) ?? '{}');
  expect(fixture).toMatchObject({
    format: 'tchou-padprobe/1',
    label: 'snes-usb',
    id: SNES_USB.id,
    mapping: '',
    rest: { pressed: [], axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1.2857] },
  });
  expect(fixture.steps[0]).toMatchObject({ position: 'bottom', buttons: [2] });
  expect(fixture.steps[10]).toMatchObject({ position: 'dpadUp', axes: [{ index: 9, value: -1 }] });
  expect(errors).toEqual([]);
});
