import { Box3, Color, Group, InstancedMesh, Matrix4, type Material } from 'three';
import { createAnimalGeometry } from '../models/animals';
import { BASE_COLORS, PALETTE } from '../models/palette';
import { createUmbrellaGeometry, umbrellaMatrix, type UmbrellaCarrier } from '../models/umbrella';

/** Vêtement et parapluie de la galerie (couleurs de la palette, bien distinctes). */
const LOOK: Readonly<Record<UmbrellaCarrier, { shirt: number; umbrella: number }>> = {
  pedestrian: { shirt: 1, umbrella: 0 },
  child: { shirt: 3, umbrella: 2 },
};

const tint = (i: number): Color => new Color(PALETTE[BASE_COLORS[i % BASE_COLORS.length]!]);

function single(mesh: InstancedMesh, matrix: Matrix4, color: Color): InstancedMesh {
  mesh.setMatrixAt(0, matrix);
  mesh.setColorAt(0, color);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Galerie (dev) : un piéton ou un enfant sous son parapluie grand ouvert (addendum 0.3 §5),
 * monté comme dans le jeu (maillages instanciés, couleur d'instance ; `dressed` : celui du corps,
 * qui ne teint que les vêtements) ; `box` : ce qu'il faut cadrer.
 */
export function createUmbrellaCarrier(
  kind: UmbrellaCarrier,
  material: Material,
  dressed: Material,
): { group: Group; box: Box3 } {
  const body = createAnimalGeometry(kind);
  const umbrella = createUmbrellaGeometry();
  const place = umbrellaMatrix(kind, 1, new Matrix4());
  const group = new Group();
  group.add(
    single(new InstancedMesh(body, dressed, 1), new Matrix4(), tint(LOOK[kind].shirt)),
    single(new InstancedMesh(umbrella, material, 1), place, tint(LOOK[kind].umbrella)),
  );
  const box = (body.boundingBox as Box3).clone();
  box.union((umbrella.boundingBox as Box3).clone().applyMatrix4(place));
  return { group, box };
}
