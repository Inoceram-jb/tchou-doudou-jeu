import { expect, test } from '@playwright/test';
import { SOUND_CATALOG } from '../../src/debug/soundCatalog';
import { watchErrors } from './support';

test('l’inventaire des sons joue chaque son, garde les verdicts et les exporte', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await page.goto('/?scene=sounds');
  await expect(page.locator('tr[data-id]')).toHaveCount(SOUND_CATALOG.length);

  // Un son de chaque sorte de lecture, sans erreur (synthèse : aucun fichier dans public/audio).
  for (const id of ['moo', 'ding', 'whistle-steam', 'taDam', 'crossing', 'spray', 'birds']) {
    await page.getByTestId(`play-${id}`).click();
  }
  await page.locator('tr[data-id="moo"] button[data-verdict="garder"]').click();
  await page.locator('tr[data-id="shutter"] button[data-verdict="refaire"]').click();
  await expect(page.getByTestId('sounds-summary')).toContainText('2 / ');

  await page.reload();
  await expect(page.locator('tr[data-id="moo"] button.on')).toHaveText('garder');
  await page.getByTestId('sounds-export-button').click();
  const exported = page.getByTestId('sounds-export');
  await expect(exported).toHaveValue(/\| moo \|.*\| garder \|/);
  await expect(exported).toHaveValue(/\| shutter \|.*\| refaire \|/);
  expect(errors).toEqual([]);
});
