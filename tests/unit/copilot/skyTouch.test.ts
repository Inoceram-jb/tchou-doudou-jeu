// @vitest-environment jsdom
import { Color, Group, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { WorldTouch } from '../../../src/copilot/WorldTouch';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { AgentCrowd } from '../../../src/life/AgentCrowd';
import { AgentView } from '../../../src/life/AgentView';
import type { SkyState } from '../../../src/sky/DayNightCycle';
import { SKY_REACTION } from '../../../src/sky/skyReactions';
import { SkyView } from '../../../src/sky/SkyView';
import { newVehiclePose } from '../../../src/train/Consist';
import type { TrainView } from '../../../src/train/TrainView';
import { DecorView } from '../../../src/world/DecorView';

// jsdom n'a pas de canvas 2D : les textures restent vides (sans message d'erreur).
HTMLCanvasElement.prototype.getContext = () => null;

/** Le copilote regarde le ciel : la Lune (nuit) ou le Soleil (jour) au milieu de l'écran. */
function setup() {
  const origin = new FloatingOrigin();
  const material = new MeshStandardMaterial();
  const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 350);
  camera.position.set(10, 4, -3);
  const sky = new SkyView();
  let showers = 0;
  const touch = new WorldTouch({
    camera,
    origin,
    crowd: new AgentCrowd(() => 0),
    agentView: new AgentView(material, origin),
    decorView: new DecorView(material, origin),
    occluders: [],
    trainView: () => ({ group: new Group(), vehicleOf: () => -1 }) as unknown as TrainView,
    locoPose: () => newVehiclePose(),
    sky,
    events: {
      touchables: () => [],
      rootOf: () => null,
      touch: () => null,
      balloonMeshes: () => [],
      santaMeshes: () => [],
    },
    starShower: () => showers++,
  });
  const look = (body: 'moon' | 'sun', night: boolean, dt = 0) => {
    const dir = sky.direction(body, new Vector3());
    camera.lookAt(camera.position.clone().add(dir.multiplyScalar(100)));
    camera.updateMatrixWorld();
    const v = night ? 1 : 0;
    const state = { stars: v, moon: v, tint: new Color(), tintAmount: 0 } as unknown as SkyState;
    sky.update(camera, state, dt);
    // En jeu, le rendu met les matrices à jour avant le clic suivant.
    sky.group.updateMatrixWorld(true);
  };
  const clickOn = (body: 'moon' | 'sun') => {
    const at = touch.debugScreenTarget(body);
    return at ? touch.touch({ x: at.x, y: at.y, pixelX: 0.002, pixelY: 0.004 }) : null;
  };
  return { touch, look, clickOn, showers: () => showers };
}

describe('Lune et Soleil sélectionnables par le copilote (V5b)', () => {
  it('la nuit, la Lune : clin d’œil, « Bonne nuit ! » et pluie d’étoiles filantes', () => {
    const t = setup();
    t.look('moon', true);
    expect(t.clickOn('moon')).toEqual([{ kind: 'sky', body: 'moon', reacted: true }]);
    expect(t.showers()).toBe(1);
    // Moins de 10 s après : la Lune est touchée, mais ne réagit pas.
    t.look('moon', true, 3);
    expect(t.clickOn('moon')).toEqual([{ kind: 'sky', body: 'moon', reacted: false }]);
    expect(t.showers()).toBe(1);
  });

  it('la nuit, pas de Soleil ; le jour, pas de Lune', () => {
    const t = setup();
    t.look('sun', true);
    expect(t.touch.debugScreenTarget('sun')).toBeNull();
    t.look('moon', false);
    expect(t.touch.debugScreenTarget('moon')).toBeNull();
  });

  it('le jour, le Soleil rit (sans étoiles filantes)', () => {
    const t = setup();
    t.look('sun', false, SKY_REACTION.cooldown);
    expect(t.clickOn('sun')).toEqual([{ kind: 'sky', body: 'sun', reacted: true }]);
    expect(t.showers()).toBe(0);
  });

  it('le Soleil est de l’autre côté du ciel que la Lune', () => {
    const sky = new SkyView();
    const moon = sky.direction('moon', new Vector3());
    const sun = sky.direction('sun', new Vector3());
    expect(Math.sign(moon.z)).toBe(-Math.sign(sun.z));
    expect(sun.y).toBeGreaterThan(0);
  });
});
