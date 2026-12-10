"""Lapin low-poly de Tchou-Doudou (0.7 B, essai 2) : construction procédurale en bmesh.

Planche de référence : docs/ref-visuelle-etude/models/rabbit.png (lapin assis en poire, grosse
tête ronde, longues oreilles dressées, ventre et bas du visage crème, bras repliés, grands pieds).

Exécution dans Blender (MCP `execute_blender_code`) :
    ns = {"__name__": "rabbit_build"}
    exec(open(r"<worktree>/assets/blender/rabbit_build.py", encoding="utf-8").read(), ns)
    result = ns["build_rabbit"]()

Repère : avant +X, haut +Z, symétrie Y = 0 (gauche = +Y), pieds à Z = 0. Un seul objet
`RabbitLowPoly`, triangulé, facettes plates, une matière par couleur dans l'ordre de la palette
TypeScript (`src/models/meshes/rabbit.ts`). Toutes les coquilles sont fermées (0 arête ouverte).
"""
import math
import random

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OBJ_NAME = "RabbitLowPoly"

# Ordre = indices de la palette TS. Teintes choisies d'après le rendu du jeu (le bois peint
# réchauffe et fonce) et non d'après l'aperçu de Blender.
PALETTE = [
    ("fur", "#B7B6BF"),  # 0 : pelage gris taupe (gris froid : le bois peint le réchauffe)
    ("cream", "#FFFDF6"),  # 1 : ventre, bas du visage, pieds, pompon
    ("earPink", "#F9B9CC"),  # 2 : intérieur des oreilles (rose froid, sinon saumon en jeu)
    ("nose", "#F59AAE"),  # 3 : truffe
    ("eyeWhite", "#FCFBF8"),  # 4 : blanc des yeux
    ("iris", "#2B1913"),  # 5 : iris brun-noir, bouche
    ("shine", "#FFFFFF"),  # 6 : reflet
]
FUR, CREAM, PINK, NOSE, WHITE, IRIS, SHINE = range(len(PALETTE))

# --- Corps et tête : un seul loft (anneaux horizontaux), 14 sommets par anneau ---------------
# Angles (degrés) depuis l'avant (+X) vers la gauche (+Y) : resserrés devant (ventre, museau).
ANGLES = [0, 20, 45, 70, 95, 120, 150, 180, -150, -120, -95, -70, -45, -20]
# (z, rayon avant, rayon arrière, rayon latéral, carré, bande au-dessus) ;
# carré < 1 : section plus carrée (joues pleines).
RINGS = [
    (0.000, 0.104, 0.118, 0.126, 1.00, "seat"),
    (0.040, 0.124, 0.134, 0.148, 1.00, "belly_low"),
    (0.122, 0.134, 0.136, 0.152, 1.00, "belly"),
    (0.262, 0.115, 0.109, 0.127, 1.00, "belly_top"),
    (0.322, 0.098, 0.087, 0.112, 1.00, "chest"),
    (0.347, 0.092, 0.069, 0.105, 1.00, "neck"),
    (0.367, 0.126, 0.082, 0.121, 0.92, "jaw"),
    (0.402, 0.166, 0.091, 0.152, 0.84, "cheek"),
    (0.447, 0.184, 0.095, 0.151, 0.86, "muzzle"),
    (0.490, 0.160, 0.092, 0.137, 0.92, "brow"),
    (0.531, 0.131, 0.079, 0.112, 1.00, "forehead"),
    (0.563, 0.094, 0.057, 0.079, 1.00, "crown"),
]
TOP = (0.022, 0.586)  # pôle du crâne (x, z)
# Irrégularité « sculptée » (symétrique) : écart de rayon relatif et de hauteur par sommet.
JITTER_R = 0.025
JITTER_Z = 0.004
JITTER_SEED = 7


def _lin(hex_color):
    """sRGB hex -> RGBA linéaire (aperçu EEVEE)."""
    out = []
    for i in (1, 3, 5):
        c = int(hex_color[i : i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def _materials():
    mats = []
    for name, hx in PALETTE:
        mname = f"rabbit_{name}"
        mat = bpy.data.materials.get(mname) or bpy.data.materials.new(mname)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = _lin(hx)
            bsdf.inputs["Roughness"].default_value = 0.8
        mat.diffuse_color = _lin(hx)
        mats.append(mat)
    return mats


def _ring_point(ring, phi_deg, jr=0.0, jz=0.0):
    z, r_front, r_back, r_side, sq = ring[:5]
    phi = math.radians(phi_deg)
    c, s = math.cos(phi), math.sin(phi)
    cc = math.copysign(abs(c) ** sq, c)
    ss = math.copysign(abs(s) ** sq, s)
    x = (r_front if c >= 0 else r_back) * cc * (1 + jr)
    return Vector((x, r_side * ss * (1 + jr), z + jz))


def _face(bm, verts, mat):
    f = bm.faces.new(verts)
    f.material_index = mat
    return f


def _quad(bm, a0, a1, b1, b0, mat, diag):
    """Quadrilatère a0-a1 (anneau bas) / b0-b1 (anneau haut) en deux triangles.

    `mat` : un indice, ou (couleur du triangle bas, couleur du triangle haut).
    `diag` : 'a0b1' ou 'a1b0' (diagonale choisie, pour la symétrie et les biseaux de couleur).
    """
    lo, hi = (mat, mat) if isinstance(mat, int) else mat
    if diag == "a0b1":
        _face(bm, (a0, a1, b1), lo)
        _face(bm, (a0, b1, b0), hi)
    else:
        _face(bm, (a0, a1, b0), lo)
        _face(bm, (a1, b1, b0), hi)


def _sector_mid(j):
    """Angle médian (signé, degrés) du secteur entre ANGLES[j] et ANGLES[j+1]."""
    a0, a1 = ANGLES[j], ANGLES[(j + 1) % len(ANGLES)]
    if abs(a0 - a1) > 180:
        a1 += 360 if a1 < a0 else -360
    return ((a0 + a1) / 2 + 180) % 360 - 180


def _body_color(band, j):
    """Couleur d'une facette du loft corps-tête (bande nommée, secteur `j` entre ANGLES[j] et j+1).

    Renvoie un indice, ou (sens, bas, haut) pour un secteur coupé en biais (bord de couleur
    oblique : ovale du ventre, masque du museau). 'in_up' : le triangle bas (couleur `bas`) prend
    tout le bord inférieur et se resserre vers l'avant en montant ; 'in_down' : le triangle haut
    (couleur `haut`) prend tout le bord supérieur et se resserre vers l'avant en descendant.
    """
    mid = abs(_sector_mid(j))
    if band == "seat":  # pointe arrondie du bas du ventre, entre les pieds
        return ("in_down", FUR, CREAM) if mid < 20 else FUR
    if band == "belly_low":
        if mid < 20:
            return CREAM
        return ("in_down", FUR, CREAM) if mid < 45 else FUR
    if band in ("belly", "belly_top"):  # ventre : ±45°
        return CREAM if mid < 45 else FUR
    if band == "chest":  # haut du ventre, arrondi sous le cou
        if mid < 20:
            return CREAM
        return ("in_up", CREAM, FUR) if mid < 45 else FUR
    if band in ("jaw", "cheek"):  # bas du visage : joues et menton crème jusqu'à ±95-120°
        if mid < 95:
            return CREAM
        if mid < 120:
            return ("in_up", CREAM, FUR) if band == "cheek" else ("in_down", FUR, CREAM)
        return FUR
    if band == "muzzle":  # la crème remonte entre les yeux, au-dessus de la truffe
        if mid < 20:
            return CREAM
        return ("in_up", CREAM, FUR) if mid < 45 else FUR
    return FUR


def _jitter():
    """Écarts symétriques (mêmes valeurs pour ±φ) : une table [anneau][|angle|]."""
    rng = random.Random(JITTER_SEED)
    table = []
    for k in range(len(RINGS)):
        row = {}
        for a in sorted({abs(a) for a in ANGLES}):
            jr = rng.uniform(-JITTER_R, JITTER_R)
            jz = rng.uniform(-JITTER_Z, JITTER_Z) if k > 0 else 0.0
            row[a] = (jr, jz)
        table.append(row)
    return table


def _loft_body(bm):
    jit = _jitter()
    rings = []
    for k, ring in enumerate(RINGS):
        rings.append([bm.verts.new(_ring_point(ring, a, *jit[k][abs(a)])) for a in ANGLES])
    n = len(ANGLES)
    mids = sorted({abs(_sector_mid(j)) for j in range(n)})
    for k in range(len(rings) - 1):
        lo, hi = rings[k], rings[k + 1]
        for j in range(n):
            j1 = (j + 1) % n
            positive = _sector_mid(j) > 0
            alt = (k + mids.index(abs(_sector_mid(j)))) % 2  # diagonales en quinconce, symétriques
            diag = ("a0b1" if alt == 0 else "a1b0") if positive else ("a1b0" if alt == 0 else "a0b1")
            col = _body_color(RINGS[k][5], j)
            if isinstance(col, tuple):
                kind, c_lo, c_hi = col
                # Côté +Y, l'avant du secteur est a0 ; côté -Y, c'est a1.
                if kind == "in_up":
                    diag = "a1b0" if positive else "a0b1"
                else:
                    diag = "a0b1" if positive else "a1b0"
                col = (c_lo, c_hi)
            _quad(bm, lo[j], lo[j1], hi[j1], hi[j], col, diag)
    # Assise plate et pôle du crâne.
    _face(bm, list(reversed(rings[0])), FUR)
    top = bm.verts.new(Vector((TOP[0], 0.0, TOP[1])))
    for j in range(n):
        _face(bm, (rings[-1][j], rings[-1][(j + 1) % n], top), FUR)


def _frame(axis, front):
    """Repère (axe, largeur, avant) orthonormé à partir d'un axe et d'une direction avant."""
    a = axis.normalized()
    f = (front - a * front.dot(a)).normalized()
    w = a.cross(f).normalized()
    return a, w, f


def _tube(bm, sections, tip, mat_of_band, cap_mat):
    """Loft fermé : `sections` = listes de points (même nombre), pôle `tip` au bout.

    La première section est fermée par un polygone plat (caché dans le corps).
    """
    n = len(sections[0])
    rows = [[bm.verts.new(p) for p in sec] for sec in sections]
    for k in range(len(rows) - 1):
        for j in range(n):
            j1 = (j + 1) % n
            col = mat_of_band(k, j)
            _quad(bm, rows[k][j], rows[k][j1], rows[k + 1][j1], rows[k + 1][j], col, "a0b1")
    tv = bm.verts.new(tip)
    for j in range(n):
        _face(bm, (rows[-1][j], rows[-1][(j + 1) % n], tv), mat_of_band(len(rows) - 1, j))
    _face(bm, list(reversed(rows[0])), cap_mat)


# --- Oreilles : section en cuillère (creux rose devant), 7 sommets ----------------------------
EAR_SECTION = [(-1.0, 0.0), (-0.78, 0.9), (0.0, 0.3), (0.78, 0.9), (1.0, 0.0), (0.5, -1.0), (-0.5, -1.0)]
# (t le long de l'oreille, demi-largeur, demi-épaisseur)
EAR_PROFILE = [(0.0, 0.026, 0.014), (0.20, 0.044, 0.016), (0.50, 0.060, 0.018), (0.78, 0.055, 0.016), (0.94, 0.036, 0.012)]
EAR_BASE = Vector((0.004, 0.047, 0.515))
EAR_TIP = Vector((-0.034, 0.112, 0.800))
EAR_YAW = 40.0  # degrés : l'intérieur rose se voit de face comme de profil
EAR_BEND = 0.016  # cambrure vers l'arrière au milieu de l'oreille


def _ear(bm, side):
    base = EAR_BASE.copy()
    tip = EAR_TIP.copy()
    base.y *= side
    tip.y *= side
    yaw = math.radians(EAR_YAW) * side
    a, w, f = _frame(tip - base, Vector((math.cos(yaw), math.sin(yaw), 0.0)))
    sections = []
    for t, hw, hd in EAR_PROFILE:
        c = base.lerp(tip, t) - f * (EAR_BEND * 4 * t * (1 - t))
        sections.append([c + w * (u * hw * side) + f * (v * hd) for u, v in EAR_SECTION])

    def color(band, j):
        if j in (1, 2) and band < len(EAR_PROFILE) - 1:
            return PINK
        return FUR

    _tube(bm, sections, tip, color, FUR)


# --- Bras repliés contre le ventre : tube hexagonal --------------------------------------------
ARM_PATH = [
    (Vector((0.020, 0.088, 0.336)), 0.030),  # dans le corps
    (Vector((0.036, 0.108, 0.310)), 0.038),  # épaule
    (Vector((0.048, 0.116, 0.232)), 0.037),  # coude
    (Vector((0.097, 0.094, 0.206)), 0.034),  # poignet
    (Vector((0.127, 0.060, 0.198)), 0.029),  # bout de la patte, arrondi
]
ARM_TIP = Vector((0.140, 0.046, 0.195))


def _ring_around(center, axis, radius, n, up=Vector((0, 0, 1)), roll=0.0):
    a = axis.normalized()
    ref = up if abs(a.dot(up)) < 0.9 else Vector((1, 0, 0))
    u = a.cross(ref).normalized()
    v = u.cross(a).normalized()
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n + roll
        pts.append(center + u * (radius * math.cos(t)) + v * (radius * math.sin(t)))
    return pts


def _arm(bm, side):
    path = [(Vector((p.x, p.y * side, p.z)), r) for p, r in ARM_PATH]
    tip = Vector((ARM_TIP.x, ARM_TIP.y * side, ARM_TIP.z))
    pts = [p for p, _ in path] + [tip]
    sections = []
    for i, (p, r) in enumerate(path):
        axis = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        sections.append(_ring_around(p, axis, r, 6, roll=math.pi / 6))
    _tube(bm, sections, tip, lambda k, j: FUR, FUR)


# --- Grands pieds crème : semelle plate, trois orteils marqués à l'avant -----------------------
FOOT_SECTION = [(-1.0, 0.0), (1.0, 0.0), (1.06, 0.55), (0.62, 1.0), (0.2, 1.0), (-0.2, 1.0), (-0.62, 1.0), (-1.06, 0.55)]
FOOT_GROOVES = (4, 5)  # sommets du dessus creusés entre les orteils
# (x local, demi-largeur, hauteur, creux des orteils)
FOOT_PROFILE = [(-0.060, 0.038, 0.040, 0.0), (0.030, 0.055, 0.058, 0.003), (0.098, 0.050, 0.046, 0.013)]
FOOT_TIP = (0.122, 0.018)
FOOT_ORIGIN = Vector((0.045, 0.108, 0.0))
FOOT_YAW = 10.0


def _foot(bm, side):
    yaw = math.radians(FOOT_YAW) * side
    fx = Vector((math.cos(yaw), math.sin(yaw), 0.0))
    fy = Vector((-math.sin(yaw), math.cos(yaw), 0.0))
    o = Vector((FOOT_ORIGIN.x, FOOT_ORIGIN.y * side, 0.0))
    sections = []
    for x, hw, h, groove in FOOT_PROFILE:
        sec = []
        for i, (u, v) in enumerate(FOOT_SECTION):
            z = v * h - (groove if i in FOOT_GROOVES else 0.0)
            sec.append(o + fx * x + fy * (u * hw) + Vector((0, 0, z)))
        sections.append(sec)
    tip = o + fx * FOOT_TIP[0] + Vector((0, 0, FOOT_TIP[1]))
    _tube(bm, sections, tip, lambda k, j: CREAM, CREAM)


# --- Ellipsoïdes facettés : cuisses et pompon --------------------------------------------------
def _ellipsoid(bm, center, radii, axes, seg, rings, mat, thetas=None):
    """Ellipsoïde low-poly : `axes` = (pôle, u, v) unitaires ; `rings` anneaux entre les pôles.

    `thetas` (degrés depuis le pôle nord) : hauteurs des anneaux, régulières par défaut.
    """
    pole, u, v = axes
    rows = []
    for i in range(1, rings + 1):
        th = math.radians(thetas[i - 1]) if thetas else math.pi * i / (rings + 1)
        ring = []
        for j in range(seg):
            ph = 2 * math.pi * j / seg + (math.pi / seg if i % 2 else 0.0)
            p = (
                center
                + pole * (radii[0] * math.cos(th))
                + u * (radii[1] * math.sin(th) * math.cos(ph))
                + v * (radii[2] * math.sin(th) * math.sin(ph))
            )
            ring.append(bm.verts.new(p))
        rows.append(ring)
    north = bm.verts.new(center + pole * radii[0])
    south = bm.verts.new(center - pole * radii[0])
    for j in range(seg):
        _face(bm, (rows[0][j], rows[0][(j + 1) % seg], north), mat)
        _face(bm, (rows[-1][(j + 1) % seg], rows[-1][j], south), mat)
    for k in range(len(rows) - 1):
        a, b = rows[k], rows[k + 1]
        for j in range(seg):
            j1 = (j + 1) % seg
            if k % 2 == 0:  # anneaux décalés d'un demi-pas : triangles en quinconce
                _face(bm, (a[j], b[j], b[j1]), mat)
                _face(bm, (a[j], b[j1], a[j1]), mat)
            else:
                _face(bm, (a[j], b[j], a[j1]), mat)
                _face(bm, (a[j1], b[j], b[j1]), mat)


HAUNCH_CENTER = Vector((-0.035, 0.106, 0.118))
HAUNCH_RADII = (0.082, 0.105, 0.116)  # (vers l'extérieur, avant-arrière, vertical)
HAUNCH_THETAS = (38, 80, 128)  # premier anneau près du pôle extérieur : cuisse ronde, pas pointue
TAIL_CENTER = Vector((-0.172, 0.0, 0.118))
TAIL_RADII = (0.045, 0.062, 0.064)  # (arrière, latéral, vertical) : gros pompon


def _haunch(bm, side):
    c = Vector((HAUNCH_CENTER.x, HAUNCH_CENTER.y * side, HAUNCH_CENTER.z))
    pole = Vector((0, side, 0))
    _ellipsoid(bm, c, HAUNCH_RADII, (pole, Vector((1, 0, 0)), Vector((0, 0, 1))), 8, 3, FUR, HAUNCH_THETAS)


def _tail(bm):
    _ellipsoid(
        bm, TAIL_CENTER, TAIL_RADII, (Vector((-1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))), 8, 3, CREAM
    )


# --- Visage : yeux, truffe, sourire (posés sur la surface de la tête par lancer de rayons) -----
def _surface(bvh, p, n, reach=0.3):
    hit = bvh.ray_cast(p + n * reach, -n, reach * 2)
    return hit[0] if hit[0] is not None else p


def _lens(bm, bvh, c, n, u, v, a, b, segs, mat, lift, dome, sink=0.012, rot=0.0):
    """Pastille fermée (lentille) plaquée sur la tête : bord projeté, centre bombé."""
    rim = []
    for i in range(segs):
        t = 2 * math.pi * i / segs + rot
        p = c + u * (a * math.cos(t)) + v * (b * math.sin(t))
        rim.append(bm.verts.new(_surface(bvh, p, n) + n * lift))
    front = bm.verts.new(_surface(bvh, c, n) + n * (lift + dome))
    back = bm.verts.new(c - n * sink)
    for i in range(segs):
        i1 = (i + 1) % segs
        _face(bm, (rim[i], rim[i1], front), mat)
        _face(bm, (rim[i1], rim[i], back), mat)


EYE_AT = (0.0755, 0.488)  # (y, z)
EYE_YAW = 37.0
EYE_PITCH = 7.0


def _eye(bm, bvh, side):
    yaw, pitch = math.radians(EYE_YAW) * side, math.radians(EYE_PITCH)
    n = Vector((math.cos(yaw) * math.cos(pitch), math.sin(yaw) * math.cos(pitch), math.sin(pitch)))
    guess = Vector((0.12, EYE_AT[0] * side, EYE_AT[1]))
    c = _surface(bvh, guess, n)
    u_out = Vector((0, 0, 1)).cross(n).normalized() * side  # horizontal, vers l'extérieur
    v = n.cross(u_out).normalized()
    if v.z < 0:
        v = -v
    _lens(bm, bvh, c, n, u_out, v, 0.034, 0.042, 8, WHITE, 0.0015, 0.002, rot=math.pi / 8)
    ci = c - u_out * 0.005 - v * 0.002
    _lens(bm, bvh, ci, n, u_out, v, 0.029, 0.038, 8, IRIS, 0.0045, 0.005, rot=math.pi / 8)
    cs = ci - u_out * 0.009 + v * 0.014
    _lens(bm, bvh, cs, n, u_out, v, 0.0085, 0.0095, 5, SHINE, 0.0095, 0.0015, rot=math.pi / 2)


# Triangle arrondi pointe en bas : (y, z).
NOSE_RIM = [(-0.034, 0.465), (0.034, 0.465), (0.017, 0.438), (0.0, 0.428), (-0.017, 0.438)]
NOSE_DOME = 0.010


def _nose(bm, bvh):
    n = Vector((1.0, 0.0, -0.12)).normalized()
    rim = [bm.verts.new(_surface(bvh, Vector((0.15, y, z)), n) + n * 0.002) for y, z in NOSE_RIM]
    c = _surface(bvh, Vector((0.15, 0.0, 0.452)), n)
    front = bm.verts.new(c + n * NOSE_DOME)
    back = bm.verts.new(c - n * 0.02)
    k = len(rim)
    for i in range(k):
        i1 = (i + 1) % k
        _face(bm, (rim[i], rim[i1], front), NOSE)
        _face(bm, (rim[i1], rim[i], back), NOSE)


# Sourire « ω » : deux arcs qui se rejoignent sous la truffe, plus le trait vertical du philtrum.
MOUTH_ARC = [(0.0, 0.409), (0.013, 0.399), (0.030, 0.400), (0.042, 0.412)]  # (y, z), côté +Y
PHILTRUM = [(0.0, 0.429), (0.0, 0.409)]
MOUTH_W = 0.0036  # demi-largeur du trait
MOUTH_H = 0.0030  # relief du trait


def _stroke(bm, bvh, line):
    """Trait fermé (prisme triangulaire) qui suit la surface de la tête, vue de face."""
    n = Vector((1, 0, 0))
    pts = [_surface(bvh, Vector((0.15, y, z)), n) for y, z in line]
    rows = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = t.cross(n).normalized()
        rows.append([
            bm.verts.new(p + side * MOUTH_W - n * 0.0015),
            bm.verts.new(p + n * MOUTH_H),
            bm.verts.new(p - side * MOUTH_W - n * 0.0015),
        ])
    for k in range(len(rows) - 1):
        for j in range(3):
            j1 = (j + 1) % 3
            _quad(bm, rows[k][j], rows[k][j1], rows[k + 1][j1], rows[k + 1][j], IRIS, "a0b1")
    _face(bm, list(reversed(rows[0])), IRIS)
    _face(bm, rows[-1], IRIS)


def _mouth(bm, bvh):
    _stroke(bm, bvh, MOUTH_ARC)
    _stroke(bm, bvh, [(-y, z) for y, z in MOUTH_ARC])
    _stroke(bm, bvh, PHILTRUM)


def build_rabbit():
    for o in list(bpy.data.objects):
        if o.name == OBJ_NAME:
            bpy.data.objects.remove(o, do_unlink=True)
    old = bpy.data.meshes.get(OBJ_NAME)
    if old:
        bpy.data.meshes.remove(old)

    bm = bmesh.new()
    counts = {}

    def part(name, fn, *args):
        before = len(bm.faces)
        fn(bm, *args)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
        counts[name] = counts.get(name, 0) + len(bm.faces) - before

    part("body", _loft_body)
    bvh = BVHTree.FromBMesh(bm)
    for side in (1, -1):
        part("ears", _ear, side)
        part("arms", _arm, side)
        part("feet", _foot, side)
        part("haunches", _haunch, side)
        part("eyes", _eye, bvh, side)
    part("tail", _tail)
    part("nose", _nose, bvh)
    part("mouth", _mouth, bvh)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for f in bm.faces:
        f.smooth = False

    mesh = bpy.data.meshes.new(OBJ_NAME)
    for mat in _materials():  # avant to_mesh, sinon tous les material_index tombent à 0
        mesh.materials.append(mat)
    bm.to_mesh(mesh)
    open_edges = sum(1 for e in bm.edges if len(e.link_faces) != 2)
    min_z = min(v.co.z for v in bm.verts)
    max_z = max(v.co.z for v in bm.verts)
    tris = len(bm.faces)
    bm.free()

    obj = bpy.data.objects.new(OBJ_NAME, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.context.view_layer.update()
    return {
        "tris": tris,
        "verts": len(mesh.vertices),
        "open_edges": open_edges,
        "z": [round(min_z, 4), round(max_z, 4)],
        "parts": counts,
        "dims": [round(d, 3) for d in obj.dimensions],
    }
