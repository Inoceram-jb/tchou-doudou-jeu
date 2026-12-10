import { ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import { dressOnly } from '../../../src/models/toyMaterials';

describe('matériau des personnages habillés', () => {
  it('la couleur d’instance ne teint que les sommets blancs (vêtements), après celle de Three', () => {
    const shader = { vertexShader: ShaderLib.standard.vertexShader };
    dressOnly(shader);
    const tint = shader.vertexShader.indexOf('#include <color_vertex>');
    const keep = shader.vertexShader.indexOf('vColor.rgb = color;');
    // Si Three renomme le chunk, le remplacement ne ferait rien sans bruit : ce test le dirait.
    expect(tint).toBeGreaterThanOrEqual(0);
    expect(keep).toBeGreaterThan(tint);
    expect(shader.vertexShader).toContain('color.r + color.g + color.b < 2.99');
  });
});
