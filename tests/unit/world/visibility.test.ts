import { Frustum, Matrix4, PerspectiveCamera, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { BIOME_DEFS } from '../../../src/world/biomes';
import { BIOMES } from '../../../src/world/biomeIds';
import { DecorView } from '../../../src/world/DecorView';
import { FALLBACK_GROUND_Y } from '../../../src/world/Environment';
import { MAX_CARVE_DEPTH } from '../../../src/world/featureCourses';
import { GROUND_UNDER_TRACK } from '../../../src/world/terrain';

/** Ce que fait le moteur de rendu avant de dessiner un objet (culling d'objet entier). */
function rendererWouldDraw(object: DecorView['mesh'], camera: PerspectiveCamera): boolean {
  if (!object.frustumCulled) return true;
  camera.updateMatrixWorld();
  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  return frustum.intersectsObject(object);
}

describe('Visibilité du monde en roulant (bug de reprise M2)', () => {
  it('le décor ajouté loin du départ n’est pas caché par une sphère englobante figée', () => {
    const view = new DecorView(new MeshStandardMaterial(), new FloatingOrigin());
    const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 350);
    view.addBatch('depart', [
      {
        kind: BIOME_DEFS.countryside.decor[0]!.kind,
        x: 0,
        y: 0,
        z: 0,
        rotation: 0,
        scale: 1,
        tint: 0,
      },
    ]);
    camera.position.set(-10, 8, 0);
    camera.lookAt(0, 0, 0);
    expect(rendererWouldDraw(view.mesh, camera)).toBe(true);

    view.removeBatch('depart');
    view.addBatch('loin', [
      {
        kind: BIOME_DEFS.countryside.decor[0]!.kind,
        x: 2000,
        y: 0,
        z: 0,
        rotation: 0,
        scale: 1,
        tint: 0,
      },
    ]);
    camera.position.set(1990, 8, 0);
    camera.lookAt(2000, 0, 0);
    expect(rendererWouldDraw(view.mesh, camera)).toBe(true);
    view.dispose();
  });

  it('le sol de repli reste sous la voie et le fond de vallée les plus bas possibles', () => {
    for (const id of BIOMES) {
      // Le fond d'une vallée de viaduc descend encore sous la voie.
      const lowestTrackBed = -BIOME_DEFS[id].trackElevation - GROUND_UNDER_TRACK - MAX_CARVE_DEPTH;
      expect(FALLBACK_GROUND_Y).toBeLessThan(lowestTrackBed);
    }
  });
});
