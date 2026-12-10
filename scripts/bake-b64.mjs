// Remplace la constante `<NOM>_MESH_B64` d'un module de maillage Blender (src/models/meshes/<id>.ts)
// par le flux base64 exporté (export_baked_mesh.py du skill blender-lowpoly-model).
//   node scripts/bake-b64.mjs src/models/meshes/rabbit.ts <fichier.b64>
// Un module à plusieurs maillages (l'avion et son hélice) : nommer la constante.
//   node scripts/bake-b64.mjs src/models/meshes/plane.ts <hélice.b64> PROPELLER_MESH_B64
import { readFileSync, writeFileSync } from 'node:fs';

const [modulePath, b64Path, constName] = process.argv.slice(2);
if (!modulePath || !b64Path) {
  console.error('usage : node scripts/bake-b64.mjs <module.ts> <fichier.b64> [NOM_MESH_B64]');
  process.exit(1);
}
const b64 = readFileSync(b64Path, 'ascii').trim();
if (!/^[A-Za-z0-9+/=]+$/.test(b64)) {
  console.error(`${b64Path} : pas du base64`);
  process.exit(1);
}
const src = readFileSync(modulePath, 'utf8');
if (constName && !/^\w+_MESH_B64$/.test(constName)) {
  console.error(`${constName} : nom attendu de la forme <NOM>_MESH_B64`);
  process.exit(1);
}
const pattern = new RegExp(
  `(${constName ? `\\b${constName}` : '_MESH_B64'} =\\s*\\n\\s*')[^']*(';)`,
);
if (!pattern.test(src)) {
  console.error(`${modulePath} : constante ${constName ?? '*_MESH_B64'} introuvable`);
  process.exit(1);
}
writeFileSync(
  modulePath,
  src.replace(pattern, (_, a, b) => a + b64 + b),
);
console.log(`${modulePath} : ${b64.length} caractères base64`);
