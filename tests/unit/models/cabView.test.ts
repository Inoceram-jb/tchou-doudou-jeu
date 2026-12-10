import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createLocomotive, LOCO_LOOK } from '../../../src/models/vehicles';
import { LOCO_IDS } from '../../../src/train/catalog';

/**
 * Vue cabine (GDD §7) : depuis la place du conducteur, rien de la loco ne doit boucher la vue
 * devant, ni l'endroit où s'affiche le tableau de bord (bug corrigé : chaudière, capot ou
 * vitre opaque qui remplissaient l'écran).
 */
describe('Vue cabine : la place du conducteur voit dehors', () => {
  it.each(LOCO_IDS)('%s : ni la chaudière, ni le capot, ni une vitre devant les yeux', (id) => {
    const mesh = new Mesh(createLocomotive(id).geometry, new MeshBasicMaterial());
    mesh.updateMatrixWorld();
    const [x, y] = LOCO_LOOK[id].cab;
    const eye = new Vector3(x, y, 0);
    const ray = new Raycaster();
    // Droit devant : rien à moins de 0,6 m.
    ray.set(eye, new Vector3(1, 0, 0));
    const ahead = ray.intersectObject(mesh)[0];
    expect(ahead?.distance ?? Infinity).toBeGreaterThan(0.6);
    // Vers le tableau de bord (0,22 m devant, 0,11 m plus bas) : rien avant lui.
    const toDashboard = new Vector3(0.22, -0.11, 0);
    ray.set(eye, toDashboard.clone().normalize());
    const dash = ray.intersectObject(mesh)[0];
    expect(dash?.distance ?? Infinity).toBeGreaterThan(toDashboard.length() + 0.01);
  });
});
