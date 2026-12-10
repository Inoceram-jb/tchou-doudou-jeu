import { CylinderGeometry, Group, Mesh, SphereGeometry, type Material } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';

export interface CabDashboard {
  readonly group: Group;
  /** Aiguille du cadran (tourne autour de son axe Z local). */
  readonly needle: Group;
  /** Petit levier (tourne autour de son axe X local). */
  readonly lever: Group;
  dispose(): void;
}

/**
 * Tableau de bord de la vue cabine (GDD §7) : planche en bois, cadran de vitesse et petit
 * levier, posés en bas du champ de vision (repère de la caméra : regard vers −Z).
 */
export function createCabDashboard(material: Material): CabDashboard {
  const panel = new PartsBuilder()
    .add(new RoundedBoxGeometry(1.5, 0.32, 0.3, 2, 0.06), PALETTE.woodDark, {})
    .add(new CylinderGeometry(0.15, 0.15, 0.04, 24), PALETTE.sun, {
      position: [0.3, 0.05, 0.16],
      rotation: [Math.PI / 2, 0, 0],
    })
    .add(new CylinderGeometry(0.125, 0.125, 0.05, 24), PALETTE.cream, {
      position: [0.3, 0.05, 0.17],
      rotation: [Math.PI / 2, 0, 0],
    })
    .add(new RoundedBoxGeometry(0.14, 0.05, 0.12, 1, 0.02), PALETTE.charcoal, {
      position: [-0.35, 0.17, 0.02],
    })
    .build();
  const needleGeometry = new PartsBuilder()
    .add(new RoundedBoxGeometry(0.02, 0.11, 0.01, 1, 0.004), PALETTE.tomato, {
      position: [0, 0.05, 0],
    })
    .add(new SphereGeometry(0.018, 8, 6), PALETTE.ink, {})
    .build();
  const leverGeometry = new PartsBuilder()
    .add(new CylinderGeometry(0.015, 0.015, 0.2, 8), PALETTE.charcoal, { position: [0, 0.1, 0] })
    .add(new SphereGeometry(0.04, 12, 8), PALETTE.tomato, { position: [0, 0.21, 0] })
    .build();

  const group = new Group();
  group.name = 'cabDashboard';
  group.add(new Mesh(panel, material));
  const needle = new Group();
  needle.position.set(0.3, 0.05, 0.2);
  needle.add(new Mesh(needleGeometry, material));
  const lever = new Group();
  lever.position.set(-0.35, 0.19, 0.02);
  lever.add(new Mesh(leverGeometry, material));
  group.add(needle, lever);
  // Bas du champ de vision, légèrement incliné vers la caméra.
  // Tout près des yeux (l'avant de la cabine est à moins d'un mètre), donc réduit.
  group.position.set(0, -0.11, -0.22);
  group.rotation.x = 0.35;
  group.scale.setScalar(0.2);
  group.visible = false;
  return {
    group,
    needle,
    lever,
    dispose(): void {
      panel.dispose();
      needleGeometry.dispose();
      leverGeometry.dispose();
    },
  };
}
