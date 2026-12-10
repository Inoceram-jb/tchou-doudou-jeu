import { expect, test } from '@playwright/test';
import { openGame, state, voice, waitSim, watchErrors } from './support';

/**
 * Critère M5 (GDD §13) : un enfant qui ne fait que maintenir A entend des lettres, des chiffres
 * et des couleurs dans les 5 premières minutes (séparé d'edu.spec.ts : le plus long des e2e).
 */
test('en maintenant A 5 min : des lettres, des chiffres et des couleurs (critère M5)', async ({
  page,
}) => {
  test.setTimeout(420_000);
  const errors = watchErrors(page);
  await openGame(page, 'seed=11&quality=0&nodepot&autodrive&timescale=16');
  await waitSim(page, 300, 400_000);
  const said = await voice(page);
  expect(
    said.some((k) => /^letter_[A-Z]$/.test(k)),
    'lettres',
  ).toBe(true);
  expect(
    said.some((k) => /^n\d+$|^milestone10$/.test(k)),
    'chiffres',
  ).toBe(true);
  expect(
    said.some((k) => /^track_|^whereIs_|^foundIt_|^color_/.test(k)),
    'couleurs',
  ).toBe(true);
  const s = await state(page);
  expect(s.drawCalls!).toBeLessThan(250);
  expect(s.triangles!).toBeLessThan(400_000);
  expect(errors).toEqual([]);
});
