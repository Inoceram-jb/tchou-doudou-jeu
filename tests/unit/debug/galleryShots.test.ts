import { describe, expect, it } from 'vitest';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { GALLERY_SHOTS, frameShot, shotSubject } from '../../../src/debug/galleryShots';
import { createLocomotive, createWagon } from '../../../src/models/vehicles';
import { LOCO_IDS, WAGON_KINDS } from '../../../src/train/catalog';

const ASPECT = 960 / 540;

/** Étendue verticale (fraction de la hauteur de l'image) et cadrage complet du sujet. */
function projection(subject: Box3, camera: PerspectiveCamera): { height: number; inside: boolean } {
  let minY = Infinity;
  let maxY = -Infinity;
  let inside = true;
  const p = new Vector3();
  for (let i = 0; i < 8; i++) {
    p.set(
      i & 1 ? subject.max.x : subject.min.x,
      i & 2 ? subject.max.y : subject.min.y,
      i & 4 ? subject.max.z : subject.min.z,
    ).project(camera);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
    if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || p.z > 1) inside = false;
  }
  return { height: (maxY - minY) / 2, inside };
}

const models = [
  ...LOCO_IDS.map((id) => ({ name: id, model: createLocomotive(id) })),
  ...WAGON_KINDS.map((kind) => ({ name: kind, model: createWagon(kind, 'sky') })),
];

// Addendum §A2 : le gros plan de la face occupe au moins 60 % de la hauteur. Les 4 angles
// montrent le véhicule entier ; de profil, un wagon long et bas (voitures) est limité par la
// largeur de l'image 16:9, d'où un plancher plus bas.
const MIN_HEIGHT = { face: 0.6, angle: 0.4 };

describe('galerie des modèles : cadrage', () => {
  for (const { name, model } of models) {
    it(`${name} : chaque prise montre tout le sujet ; la face, sur 60 % de la hauteur au moins`, () => {
      model.geometry.computeBoundingBox();
      const body = model.geometry.boundingBox!;
      for (const shot of GALLERY_SHOTS) {
        const camera = new PerspectiveCamera(30, ASPECT, 0.1, 200);
        const subject = shotSubject(body, model.eyes, shot);
        frameShot(subject, shot, camera);
        const seen = projection(subject, camera);
        expect(seen.inside, `${name} ${shot} cadré`).toBe(true);
        const min = shot === 'face' ? MIN_HEIGHT.face : MIN_HEIGHT.angle;
        expect(seen.height, `${name} ${shot} hauteur`).toBeGreaterThanOrEqual(min);
      }
    });
  }

  it('la vue de face regarde le nez (+X), la vue arrière la queue (−X)', () => {
    const model = createLocomotive('express');
    model.geometry.computeBoundingBox();
    const body = model.geometry.boundingBox!;
    const camera = new PerspectiveCamera(30, ASPECT, 0.1, 200);
    frameShot(shotSubject(body, model.eyes, 'front'), 'front', camera);
    expect(camera.position.x).toBeGreaterThan(body.max.x);
    frameShot(shotSubject(body, model.eyes, 'rear'), 'rear', camera);
    expect(camera.position.x).toBeLessThan(body.min.x);
  });

  it('le gros plan de la face d’une loco cadre ses yeux, plus serré que la vue de face', () => {
    const model = createLocomotive('steam');
    model.geometry.computeBoundingBox();
    const body = model.geometry.boundingBox!;
    const face = shotSubject(body, model.eyes, 'face');
    const eyes = model.eyes!;
    expect(face.containsPoint(new Vector3(eyes.x, eyes.y, eyes.spread))).toBe(true);
    const whole = shotSubject(body, model.eyes, 'front');
    expect(face.max.y - face.min.y).toBeLessThan(whole.max.y - whole.min.y);
  });
});
