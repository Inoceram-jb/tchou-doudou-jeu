import { expect, test } from '@playwright/test';
import { openGame, waitSim, watchErrors } from './support';

/**
 * Addendum 1.0.2 A : WASD en plus des flèches. `event.code` est une position : sur un clavier
 * français, ce sont les touches Z, Q, S, D.
 */
test('WASD conduit comme les flèches : W avance, A et D aiguillent, S ralentit', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await openGame(page, 'seed=7&quality=0&nodepot');
  for (const code of ['KeyW', 'KeyA', 'KeyD', 'KeyS']) {
    await page.keyboard.press(code);
    await waitSim(page, 0.3);
  }
  const pressed = await page.evaluate(() =>
    window
      .__tchou!.actions.filter((a) => a.slot === 'P1' && a.phase === 'press')
      .map((a) => a.action),
  );
  expect(pressed).toEqual(['ACCELERATE', 'JUNCTION_LEFT', 'JUNCTION_RIGHT', 'BRAKE']);
  expect(errors).toEqual([]);
});
