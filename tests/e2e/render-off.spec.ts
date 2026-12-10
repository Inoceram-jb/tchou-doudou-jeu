import { expect, test, type Page } from '@playwright/test';
import { openGame, state, waitSim, watchErrors } from './support';

/**
 * Addendum 0.8.1 A5 : `?off=beam,halo,aa` coupe le faisceau du phare, les halos ou
 * l'anticrénelage, pour chercher la cause des taches du halo sur l'iPad. Sans le paramètre,
 * rien ne change.
 */
const NIGHT = 'quality=0&nodepot&seed=7&time=480';

const antialias = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector('canvas')!;
    return (canvas.getContext('webgl2') as WebGL2RenderingContext).getContextAttributes()!
      .antialias;
  });

/** Draw calls de la nuit, phare allumé, train à l'arrêt. */
async function nightCalls(page: Page, query: string): Promise<number> {
  await openGame(page, query);
  await waitSim(page, 2);
  return (await state(page)).drawCalls!;
}

test('?off=aa : le canvas sans anticrénelage ; sans le paramètre, avec', async ({ page }) => {
  const errors = watchErrors(page);
  await openGame(page, NIGHT);
  expect(await antialias(page)).toBe(true);
  await openGame(page, `${NIGHT}&off=aa`);
  expect(await antialias(page)).toBe(false);
  expect(errors).toEqual([]);
});

test('?off=beam, ?off=halo : le faisceau et le halo du phare ne sont plus dessinés', async ({
  page,
}) => {
  const errors = watchErrors(page);
  const all = await nightCalls(page, NIGHT);
  const noBeam = await nightCalls(page, `${NIGHT}&off=beam`);
  const noHalo = await nightCalls(page, `${NIGHT}&off=halo`);
  const neither = await nightCalls(page, `${NIGHT}&off=beam,halo`);
  expect(noBeam).toBe(all - 1);
  expect(noHalo).toBeLessThan(all);
  expect(neither).toBe(noHalo - 1);
  expect(errors).toEqual([]);
});
