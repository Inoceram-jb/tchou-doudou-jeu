import { expect, test } from '@playwright/test';

/**
 * Critères M1 et M7 (GDD §13) : le train roule 25 minutes (plus qu'une session) sans fin de
 * voie ni erreur, la mémoire reste stable (pas de fuite de chunks). Temps accéléré ×32, train
 * en pilote automatique, toutes les surprises débloquées (feux d'artifice de la ville, voie
 * arc-en-ciel, Bonbons) ; il traverse les trois biomes rares. Mesures à 15 et 25 min.
 */
test.use({
  viewport: { width: 640, height: 360 },
  launchOptions: { args: ['--js-flags=--expose-gc'] },
});

type State = Record<string, number>;

test('25 minutes de trajet : voie infinie, mémoire stable, 0 erreur', async ({ page }) => {
  test.setTimeout(900_000);
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  // Départ à l'heure 300 : la première nuit (ciel, phare, halos, hiboux envoyés au GPU à leur
  // premier affichage) se termine avant la mesure de 5 min ; elle n'est pas une fuite (M4).
  // `session=3600` : le minuteur par défaut (15 min) mettrait le train au lit avant la fin.
  // ×32 (le maximum) : 25 minutes simulées en moins de 2 minutes réelles (addendum 0.1.1 §A5).
  await page.goto('/?debug&seed=2024&timescale=32&autodrive&time=300&unlock=all&session=3600');
  await page.waitForFunction(() => window.__tchou?.ready === true);

  const snapshot = async (): Promise<State & { heap: number }> =>
    page.evaluate(() => {
      (window as unknown as { gc?: () => void }).gc?.();
      const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      return { ...window.__tchou!.state(), heap: memory?.usedJSHeapSize ?? 0 };
    });
  const waitSim = async (seconds: number) =>
    page.waitForFunction((s) => (window.__tchou?.state().simSeconds ?? 0) >= s, seconds, {
      timeout: 420_000,
      polling: 500,
    });

  // Les pools (voie, branches d'aiguillage, décor) atteignent leur taille de croisière après
  // quelques aiguillages, et chaque nouveauté (gâteau, port, chameau…) envoie sa géométrie au GPU
  // à sa première apparition : avec Bonbons débloqué, la graine 2024 découvre les trois biomes
  // rares entre 5 et 10 min, puis les géométries restent sur un plateau (165 ± 4 jusqu'à 30 min,
  // relevé du jalon 0.4 E). On compare donc 15 et 25 min, chaque fois le plus bas de trois
  // relevés à une minute d'écart : un pic passager (un événement en scène) ne compte pas.
  const window3 = async (end: number): Promise<State & { heap: number; ownTextures: number }> => {
    const shots: (State & { heap: number })[] = [];
    for (const at of [end - 120, end - 60, end]) {
      await waitSim(at);
      shots.push(await snapshot());
    }
    const low = (of: (s: State) => number) => Math.min(...shots.map(of));
    // Hors cache des lettres et des emojis (une texture à la première lettre de chaque ballon).
    const own = (s: State) => s.textures! - s.cachedTextures!;
    return { ...shots.at(-1)!, geometries: low((s) => s.geometries!), ownTextures: low(own) };
  };
  const early = await window3(900);
  const late = await window3(1500);

  // La voie ne s'est jamais arrêtée : ≈ 13 m/s pendant 25 minutes.
  expect(late.frontS).toBeGreaterThan(13 * 1500 * 0.95);
  expect(late.speed).toBeCloseTo(13, 0);
  // Devant le train : 400 m de voie, ou la pointe d'un aiguillage en attente de choix.
  if (late.pendingJunctionS! < 0) expect(late.endS! - late.frontS!).toBeGreaterThanOrEqual(400);
  else expect(late.endS).toBeGreaterThanOrEqual(late.frontS!);
  // Aiguillages franchis tout seuls (direction par défaut) : 45 à 90 s à 8 m/s, plus vite à 13 m/s.
  expect(late.junctionsPassed).toBeGreaterThanOrEqual(16);
  // Surprises en route : voie arc-en-ciel, feux d'artifice de la ville la nuit.
  expect(late.rainbowTrack).toBe(1);
  expect(late.cityFireworks).toBe(1);
  // Le floating origin a bien été utilisé.
  expect(Math.abs(late.originX!) + Math.abs(late.originZ!)).toBeGreaterThan(1000);
  // Ressources GPU en plateau : pas de géométrie ni de texture qui s'accumule. Les pools
  // (chunks de terrain, branches) atteignent leur pic au hasard des reliefs et des biomes : 5 au
  // plus de 15 à 25 min. Une fuite ajouterait une géométrie par chunk recyclé, des dizaines par
  // minute.
  expect(late.geometries! - early.geometries!).toBeLessThanOrEqual(5);
  // Hors cache (bornée par l'alphabet) : 4 au plus (première nuit de la ville, etc.). Chaque
  // événement spontané libère ses géométries et textures quand il se termine.
  expect(late.ownTextures).toBeLessThanOrEqual(early.ownTextures + 4);
  expect(late.cachedTextures).toBeLessThanOrEqual(60);
  // Données de la voie et du décor bornées.
  expect(late.segments).toBeLessThan(150);
  // Les lots sont parfois incomplets (coupés aux aiguillages) : borne absolue.
  expect(late.trackBatches).toBeLessThanOrEqual(20);
  // Décor et terrain : bornés par la capacité du BatchedMesh et le couloir de ±150 m.
  expect(late.decorInstances).toBeLessThanOrEqual(9000);
  expect(late.chunks).toBeLessThan(140);
  // Pièces spéciales (ponts, tunnels…) : rencontrées en route, recyclées avec la voie.
  expect(late.features).toBeLessThanOrEqual(8);
  // Tas JS stable (après ramasse-miettes forcé).
  if (early.heap > 0) expect(late.heap - early.heap).toBeLessThan(15 * 1024 * 1024);
  // Les trois biomes rares traversés (addendum 0.4, jalon E : Bonbons débloqué par `unlock=all`).
  const seen: string[] = await page.evaluate(
    () => JSON.parse(localStorage.getItem('petit-train.save') ?? '{}').progress?.biomesSeen ?? [],
  );
  expect(seen).toEqual(expect.arrayContaining(['desert', 'sea', 'candy']));
  expect(errors).toEqual([]);
});
