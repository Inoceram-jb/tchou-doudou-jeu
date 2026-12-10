import { describe, expect, it } from 'vitest';
import { createDecorGeometry, type DecorKind } from '../../../src/models/decor';
import {
  createLogWagon,
  createPassengerWagon,
  createSteamLocomotive,
  createTankWagon,
  createWheelGeometry,
  type VehicleModel,
} from '../../../src/models/vehicles';

const extent = (m: VehicleModel) => {
  const box = m.geometry.boundingBox!;
  return { x: box.max.x - box.min.x, y: box.max.y - box.min.y, z: box.max.z - box.min.z };
};

describe('Modèles procéduraux (style jouet en bois)', () => {
  const models: [string, VehicleModel][] = [
    ['loco vapeur', createSteamLocomotive()],
    ['voyageurs', createPassengerWagon('#3E8EDE')],
    ['bois', createLogWagon('#46A758')],
    ['citerne', createTankWagon('#FFC53D')],
  ];

  it.each(models)('%s : une seule géométrie colorée par sommet, à la bonne longueur', (_, m) => {
    expect(m.geometry.getAttribute('color')).toBeDefined();
    expect(m.geometry.getAttribute('uv')).toBeDefined();
    expect(extent(m).x).toBeGreaterThan(m.length - 0.2);
    expect(extent(m).x).toBeLessThan(m.length + 0.4);
    expect(extent(m).z).toBeLessThan(2);
  });

  it('la loco a 6 roues et une cheminée ; les wagons 4 roues', () => {
    const [, loco] = models[0]!;
    expect(loco.wheels).toHaveLength(6);
    expect(loco.chimneyTop).toBeDefined();
    for (const [, wagon] of models.slice(1)) expect(wagon.wheels).toHaveLength(4);
  });

  it('la roue et chaque objet de décor se construisent', () => {
    expect(createWheelGeometry().getAttribute('position').count).toBeGreaterThan(0);
    for (const kind of ['roundTree', 'pineTree', 'bush', 'fence'] as DecorKind[]) {
      expect(createDecorGeometry(kind).getAttribute('color')).toBeDefined();
    }
  });
});

describe('Lueur de nuit (fenêtres, ampoules) : attribut `glow` de PartsBuilder', () => {
  it('0 par défaut, 1 sur les parties qui s’allument la nuit, même géométrie fusionnée', async () => {
    const { BoxGeometry } = await import('three');
    const { PartsBuilder } = await import('../../../src/models/PartsBuilder');
    const g = new PartsBuilder()
      .add(new BoxGeometry(1, 1, 1), '#ff0000')
      .add(new BoxGeometry(1, 1, 1), '#2E4466', { position: [2, 0, 0] }, { glow: 1 })
      .build();
    const glow = g.getAttribute('glow');
    const pos = g.getAttribute('position');
    let lit = 0;
    for (let i = 0; i < glow.count; i++) {
      expect(glow.getX(i)).toBe(pos.getX(i) > 1 ? 1 : 0);
      lit += glow.getX(i);
    }
    expect(lit).toBeGreaterThan(0);
  });

  it('un modèle déjà assemblé se pose ailleurs en gardant ses couleurs et sa lueur', async () => {
    const { BoxGeometry, Color } = await import('three');
    const { PartsBuilder } = await import('../../../src/models/PartsBuilder');
    const bear = new PartsBuilder()
      .add(new BoxGeometry(1, 1, 1), '#ff0000')
      .add(new BoxGeometry(0.2, 0.2, 0.2), '#000000', { position: [0.6, 0, 0] }, { glow: 1 })
      .build();
    const g = new PartsBuilder()
      .add(new BoxGeometry(1, 1, 1), '#00ff00')
      .addBuilt(bear, { position: [10, 0, 0], scale: [2, 2, 2] })
      .build();
    const pos = g.getAttribute('position');
    const color = g.getAttribute('color');
    const glow = g.getAttribute('glow');
    const seen = new Set<string>();
    for (let i = 0; i < pos.count; i++) {
      const c = new Color(color.getX(i), color.getY(i), color.getZ(i)).getHexString();
      seen.add(c);
      // L'œil (x de 0,5 à 0,7) doublé puis décalé de 10 : de 11 à 11,4, et il luit toujours.
      if (c === '000000') {
        expect(Math.abs(pos.getX(i) - 11.2)).toBeCloseTo(0.2);
        expect(glow.getX(i)).toBe(1);
      }
      if (c === 'ff0000') expect(Math.abs(pos.getX(i) - 10)).toBeCloseTo(1);
    }
    expect([...seen].sort()).toEqual(['000000', '00ff00', 'ff0000']);
  });

  it('la lanterne du fourgon de queue s’allume de sa propre couleur, rouge (0.4.1 B1)', async () => {
    const { Color } = await import('three');
    const { createCaboose } = await import('../../../src/models/vehicles/passengerWagons');
    const { GLOW_OWN } = await import('../../../src/models/PartsBuilder');
    const g = createCaboose('#3E8EDE').geometry;
    const glow = g.getAttribute('glow');
    const color = g.getAttribute('color');
    const own = new Set<string>();
    for (let i = 0; i < glow.count; i++) {
      if (glow.getX(i) !== GLOW_OWN) continue;
      own.add(new Color(color.getX(i), color.getY(i), color.getZ(i)).getHexString());
    }
    expect([...own]).toHaveLength(1);
    const red = new Color(`#${[...own][0]}`);
    expect(red.r).toBeGreaterThan(red.g * 1.5);
  });

  it('les fenêtres des maisons et l’ampoule des lampadaires s’allument', async () => {
    const { createDecorGeometry } = await import('../../../src/models/decor');
    for (const kind of ['farmhouse', 'building', 'tallBuilding', 'chalet', 'lamppost'] as const) {
      const glow = createDecorGeometry(kind).getAttribute('glow');
      let lit = 0;
      for (let i = 0; i < glow.count; i++) lit += glow.getX(i);
      expect(lit, kind).toBeGreaterThan(0);
    }
    const tree = createDecorGeometry('roundTree').getAttribute('glow');
    let lit = 0;
    for (let i = 0; i < tree.count; i++) lit += tree.getX(i);
    expect(lit).toBe(0);
  });
});
