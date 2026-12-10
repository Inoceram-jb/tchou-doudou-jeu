"""Nettoie des .blend avant publication (0.9 C, docs/publication.md) : les chemins de la machine
(sortie du rendu, dossier des sélecteurs de fichiers) deviennent « // ». Blender ne copie une chaîne
que jusqu'à son zéro final et écrit le tampon entier : l'ancienne fin du chemin resterait dans le
fichier. On remplit donc d'abord le tampon, puis on pose la valeur courte. Vérifier ensuite avec
`npm run publish:public -- --dry` (il décompresse les .blend et y cherche les motifs interdits).

    "<blender.exe>" -b --factory-startup --python scripts/blend-clean.py -- assets/blender/a.blend …
"""

import sys

import bpy

NEUTRAL = '//'


def scrub(owner, prop: str, as_bytes: bool) -> bool:
    """Remplit le tampon de `owner.prop` puis y pose NEUTRAL ; vrai si la valeur a changé."""
    old = getattr(owner, prop)
    if old in (NEUTRAL, NEUTRAL.encode()):
        return False
    length = owner.bl_rna.properties[prop].length_max - 1
    filler = '0' * length
    setattr(owner, prop, filler.encode() if as_bytes else filler)
    setattr(owner, prop, NEUTRAL.encode() if as_bytes else NEUTRAL)
    return True


def clean() -> list[str]:
    changed = []
    for scene in bpy.data.scenes:
        if scrub(scene.render, 'filepath', False):
            changed.append(f'scène {scene.name} : sortie du rendu')
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                params = getattr(space, 'params', None) if space.type == 'FILE_BROWSER' else None
                if params is not None and scrub(params, 'directory', True):
                    changed.append(f'écran {screen.name} : dossier du sélecteur')
    return changed


def main() -> None:
    files = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
    bpy.context.preferences.filepaths.save_version = 0  # pas de copie .blend1 à côté
    for path in files:
        bpy.ops.wm.open_mainfile(filepath=path, load_ui=True)
        changed = clean()
        if changed:
            bpy.ops.wm.save_mainfile(filepath=path, compress=True)
        print(f'BLEND-CLEAN {path} : {", ".join(changed) if changed else "rien à changer"}')


main()
