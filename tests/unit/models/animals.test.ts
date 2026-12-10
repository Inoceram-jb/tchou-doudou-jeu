import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AGENT_INFO, AGENT_KINDS } from '../../../src/life/agentKinds';
import { AGENT_SCALE } from '../../../src/life/AgentView';
import { PERCH_HEIGHT } from '../../../src/life/population';
import { createAnimalGeometry } from '../../../src/models/animals';
import { createDecorGeometry } from '../../../src/models/decor';

describe('Modèles des agents d’ambiance', () => {
  it.each(AGENT_KINDS)('%s : une géométrie colorée, posée au sol (ou à flot), légère', (kind) => {
    const g = createAnimalGeometry(kind);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('glow')).toBeDefined();
    const box = g.boundingBox!;
    // À flot, la coque plonge un peu sous la ligne de flottaison (l'origine) ; perché (hibou),
    // la queue pend sous les pattes.
    const afloat = AGENT_INFO[kind].habitat === 'water';
    const perched = AGENT_INFO[kind].perched === true;
    expect(box.min.y).toBeGreaterThanOrEqual(afloat ? -0.4 : perched ? -0.15 : -0.05);
    expect(box.max.y).toBeLessThan(2.2);
    expect(g.getAttribute('position').count / 3).toBeLessThan(3000);
  });

  describe('lapin low-poly (0.7 B)', () => {
    const g = createAnimalGeometry('rabbit');
    const box = g.boundingBox!;
    const pos = g.getAttribute('position');

    it('tient dans le budget : 600 à 1 000 triangles', () => {
      expect(pos.count / 3).toBeGreaterThanOrEqual(600);
      expect(pos.count / 3).toBeLessThanOrEqual(1000);
    });

    it('est assis en poire, pieds posés au sol, symétrique', () => {
      expect(Math.abs(box.min.y)).toBeLessThan(0.005);
      // Bien plus haut que long (l'ancien, à quatre pattes : 0,65 m de haut pour 0,58 de long).
      expect(box.max.y).toBeGreaterThan(1.6 * (box.max.x - box.min.x));
      expect(box.max.z + box.min.z).toBeCloseTo(0, 2);
    });

    it('dresse deux oreilles séparées au-dessus de la tête', () => {
      // Au-dessus de 0,7 m, rien que les oreilles : des sommets des deux côtés, aucun au milieu.
      const sides = { left: 0, right: 0 };
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) < 0.7) continue;
        expect(Math.abs(pos.getZ(i))).toBeGreaterThan(0.03);
        sides[pos.getZ(i) > 0 ? 'right' : 'left']++;
      }
      expect(sides.left).toBeGreaterThan(0);
      expect(sides.right).toBeGreaterThan(0);
    });
  });

  describe('hibou low-poly (0.7 C : Meshy retouché)', () => {
    const g = createAnimalGeometry('owl');
    const box = g.boundingBox!;
    const pos = g.getAttribute('position');
    // Semelles : les sommets les plus bas de l'avant (la queue, derrière, pend plus bas).
    const soles: [number, number][] = [];
    for (let i = 0; i < pos.count; i++) {
      if (pos.getX(i) > -0.2 && pos.getY(i) < 0.01) soles.push([pos.getX(i), pos.getZ(i)]);
    }

    it('tient dans le budget : 600 à 1 200 triangles (Meshy, un peu plus cher, accepté)', () => {
      expect(pos.count / 3).toBeGreaterThanOrEqual(600);
      expect(pos.count / 3).toBeLessThanOrEqual(1200);
    });

    it('se tient debout, pattes à y = 0, symétrique, à la taille des perchoirs', () => {
      expect(soles.length).toBeGreaterThan(0);
      for (const [x, z] of soles)
        expect(Math.hypot(x, z), 'semelle sous le corps').toBeLessThan(0.3);
      let low = Infinity;
      for (let i = 0; i < pos.count; i++) if (pos.getX(i) > -0.2) low = Math.min(low, pos.getY(i));
      expect(Math.abs(low)).toBeLessThan(0.005);
      // `PERCH_HEIGHT` est calé sur l'ancien hibou (0,95 m, aigrettes comprises).
      expect(box.max.y).toBeGreaterThan(0.75);
      expect(box.max.y).toBeLessThan(0.95);
      expect(box.max.z + box.min.z).toBeCloseTo(0, 2);
    });

    it('a deux aigrettes séparées au sommet de la tête', () => {
      const sides = { left: 0, right: 0 };
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) < 0.825) continue;
        expect(Math.abs(pos.getZ(i))).toBeGreaterThan(0.1);
        sides[pos.getZ(i) > 0 ? 'right' : 'left']++;
      }
      expect(sides.left).toBeGreaterThan(0);
      expect(sides.right).toBeGreaterThan(0);
    });

    it('se pose sur ses perchoirs : pattes sur le houppier ou le chapeau, pointe du sapin dans le ventre', () => {
      const ray = new Raycaster();
      const down = new Vector3(0, -1, 0);
      // Surface du perchoir sous un point du modèle, à l'échelle du jeu (`AGENT_SCALE`).
      const surface = (mesh: Mesh, x: number, z: number, turn: number): number | undefined => {
        const p = new Vector3(x, 0, z).multiplyScalar(AGENT_SCALE);
        ray.set(p.setY(10).applyAxisAngle(new Vector3(0, 1, 0), turn), down);
        return ray.intersectObject(mesh)[0]?.point.y;
      };
      for (const kind of ['roundTree', 'mushroom'] as const) {
        const mesh = new Mesh(createDecorGeometry(kind), new MeshBasicMaterial());
        const h = PERCH_HEIGHT[kind]!;
        // Tourné vers la voie : n'importe quel cap.
        for (const turn of [0, 1, 2, 3, 4, 5]) {
          // Semelles : enfoncées de 2 cm au plus, en l'air de 3 cm au plus.
          for (const [x, z] of soles) {
            const gap = h - surface(mesh, x, z, turn)!;
            expect(gap, `${kind} : semelle enfoncée`).toBeGreaterThan(-0.02);
            expect(gap, `${kind} : semelle en l'air`).toBeLessThan(0.03);
          }
          // La queue pend sans s'enfoncer de plus de 3 cm dans le perchoir.
          for (let i = 0; i < pos.count; i++) {
            if (pos.getX(i) > -0.2) continue;
            const under = surface(mesh, pos.getX(i), pos.getZ(i), turn);
            if (under === undefined) continue;
            expect(h + pos.getY(i) * AGENT_SCALE - under, `${kind} : queue`).toBeGreaterThan(-0.03);
          }
        }
      }
      for (const kind of ['pineTree', 'snowPine'] as const) {
        const tree = createDecorGeometry(kind);
        tree.computeBoundingBox();
        const tip = tree.boundingBox!.max.y;
        const into = (tip - PERCH_HEIGHT[kind]!) / AGENT_SCALE;
        expect(into, `${kind} : la pointe entre dans le ventre`).toBeGreaterThan(0.1);
        expect(into, `${kind} : sans ressortir dans le dos`).toBeLessThan(0.4);
      }
    });

    it('regarde vers +X : la pointe du bec est devant, au milieu, sous les yeux', () => {
      let front = 0;
      for (let i = 1; i < pos.count; i++) if (pos.getX(i) > pos.getX(front)) front = i;
      expect(Math.abs(pos.getZ(front))).toBeLessThan(0.01);
      expect(pos.getY(front)).toBeGreaterThan(0.5);
      expect(pos.getY(front)).toBeLessThan(0.62);
    });
  });

  it('le hibou n’a plus de branche (il se perche sur le décor)', () => {
    const box = createAnimalGeometry('owl').boundingBox!;
    // La branche de 0,7 m débordait du corps ; le hibou Meshy, ailes comprises, fait 0,52 m.
    expect(box.max.z - box.min.z).toBeLessThan(0.55);
  });
});
