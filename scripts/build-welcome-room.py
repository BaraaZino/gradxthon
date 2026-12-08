"""Build the room's tabletop and regalia as a Blender-importable glTF.

Run from any directory with Python 3. The paper texture is an oblique
orthographic capture of the site's existing Three.js world.
"""

import json
import math
import struct
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DESTINATION = ROOT / "public/journey/welcome-room.glb"
PHOTO = Path(__file__).with_name("journey-overview.jpg")

# sRGB swatches converted to glTF's linear material factors.
PALETTE = {
    "Walnut": ("775643", 0.0, 0.74),
    "Walnut edge": ("644535", 0.0, 0.7),
    "Walnut end grain": ("946d50", 0.0, 0.78),
    "Paper": ("eee3c5", 0.0, 0.93),
    "Map cover ink": ("176362", 0.0, 0.85),
    "Ink": ("e2e2e2", 0.0, 1.0),
    "Mortarboard cloth": ("161923", 0.0, 0.78),
    "Tassel thread": ("252830", 0.0, 0.82),
    "Sash satin": ("a1c9e1", 0.0, 0.46),
    "Sash seam": ("7598b2", 0.0, 0.65),
    "Trophy gold": ("d6a949", 0.52, 0.29),
    "Trophy highlight": ("ecd083", 0.42, 0.32),
    "Trophy base": ("29221d", 0.08, 0.44),
}
surfaces = defaultdict(list)


def triangle(name, material, a, b, c, uv=None):
    surfaces[name, material].append(((a, b, c), uv))


def face(name, material, points):
    for i in range(1, len(points) - 1):
        triangle(name, material, points[0], points[i], points[i + 1])


def outline(width, depth, bevel):
    x, z = width / 2, depth / 2
    return [
        (-x + bevel, -z), (-x, -z + bevel), (-x, z - bevel),
        (-x + bevel, z), (x - bevel, z), (x, z - bevel),
        (x, -z + bevel), (x - bevel, -z),
    ]


def rotate(x, z, angle):
    c, s = math.cos(angle), math.sin(angle)
    return x * c - z * s, x * s + z * c


def stack(name, origin, levels, cap_material, angle=0):
    """Join horizontal contours to make aprons, bevels and tapered solids."""
    ox, oy, oz = origin
    previous = None
    for height, contour, material in levels:
        ring = []
        for x, z in contour:
            x, z = rotate(x, z, angle)
            ring.append((ox + x, oy + height, oz + z))
        if previous is None:
            face(name, cap_material, ring[::-1])
        else:
            for i, point in enumerate(ring):
                j = (i + 1) % len(ring)
                face(name, material, [previous[i], previous[j], ring[j], point])
        previous = ring
    face(name, cap_material, ring)


def box(name, position, size, material, bevel=0.005, angle=0, edge=None):
    w, h, d = size
    edge = edge or material
    inner = outline(w - 2 * bevel, d - 2 * bevel, bevel)
    outer = outline(w, d, bevel)
    stack(name, position, [
        (0, inner, edge), (bevel, outer, edge),
        (h - bevel, outer, edge), (h, inner, edge),
    ], material, angle)


def ring(rx, rz, count=32):
    return [(rx * math.sin(a), rz * math.cos(a))
            for a in (math.tau * i / count for i in range(count))]


# A small walnut table with an apron and tapered legs.
for x in (-1.05, 1.05):
    for z in (-0.62, 0.62):
        stack("Table legs", (x, 0, z), [
            (0, outline(.084, .084, .006), "Walnut edge"),
            (.10, outline(.091, .091, .006), "Walnut"),
            (.85, outline(.132, .132, .008), "Walnut"),
        ], "Walnut")
for z in (-.64, .64):
    box("Apron", (0, .75, z), (2.18, .14, .085), "Walnut edge")
for x in (-1.07, 1.07):
    box("Apron", (x, .75, 0), (.085, .14, 1.23), "Walnut edge")
box("Tabletop", (0, .87, 0), (2.40, .097, 1.52), "Walnut", .016,
    edge="Walnut end grain")

# The fold runs down the center of the paper. The left leaf lies flat and the
# right leaf rotates about this centerline before the camera enters the map.
PAPER_WIDTH, PAPER_DEPTH = 1.57, .84
PAPER_X, PAPER_Z = -.29, .24
HINGE = (PAPER_X, .987, PAPER_Z)
FOLDING_LEAF = "Map folding paper", "Map folding print", "Map back cover"


def sheet(u, v, offset=0):
    x, z = (u - .5) * PAPER_WIDTH, (v - .5) * PAPER_DEPTH
    curl = .018 * u ** 8 * v ** 5 + .012 * (1 - u) ** 7 * (1 - v) ** 4
    crease = .0018 * math.cos(u * math.tau * 3) * math.sin(v * math.pi)
    return PAPER_X + x, .976 + curl + crease + offset, PAPER_Z + z


for j in range(12):
    for i in range(20):
        folding = i >= 10
        paper = "Map folding paper" if folding else "Map fixed paper"
        print_name = "Map folding print" if folding else "Map fixed print"
        uvs = [(i / 20, j / 12), (i / 20, (j + 1) / 12),
               ((i + 1) / 20, (j + 1) / 12), ((i + 1) / 20, j / 12)]
        face(paper, "Paper", [sheet(*point) for point in uvs])
        area = [(.025 + u * .95, .045 + v * .91) for u, v in uvs]
        a, b, c, d = [sheet(u, v, .0015) for u, v in area]
        triangle(print_name, "Ink", a, b, c, uvs[:3])
        triangle(print_name, "Ink", a, c, d, [uvs[0], uvs[2], uvs[3]])

# Restrained print on the map's outside panel. The full illustration is inside.
for u1, v1, u2, v2 in [
    (.545, .05, .955, .063), (.545, .938, .955, .951),
    (.545, .063, .551, .938), (.949, .063, .955, .938),
    (.64, .32, .86, .385), (.695, .435, .805, .451),
    (.723, .48, .777, .492),
]:
    face("Map back cover", "Map cover ink", [
        sheet(u1, v2, -.0015), sheet(u1, v1, -.0015),
        sheet(u2, v1, -.0015), sheet(u2, v2, -.0015),
    ])

# The black mortarboard and black hanging tassel shown in KFUPM's uniform guide.
cap = (.69, .967, -.36)
stack("Mortarboard crown", cap, [
    (0, ring(.175, .149), "Mortarboard cloth"),
    (.105, ring(.188, .162), "Mortarboard cloth"),
    (.131, ring(.213, .180), "Mortarboard cloth"),
], "Mortarboard cloth")
hat_angle = .28
box("Mortarboard square", (cap[0], 1.098, cap[2]), (.52, .021, .52),
    "Mortarboard cloth", .004, hat_angle)
stack("Mortarboard button", (cap[0], 1.117, cap[2]), [
    (0, ring(.026, .026, 16), "Tassel thread"),
    (.012, ring(.021, .021, 16), "Tassel thread"),
], "Tassel thread")
cord = [(0, 1.127, 0), (-.09, 1.124, .10), (-.20, 1.124, .23),
        (-.246, 1.12, .275), (-.251, 1.077, .278), (-.247, 1.025, .292)]
cord = [(cap[0] + x, y, cap[2] + z) for x, y, z in cord]
for a, b in zip(cord, cord[1:]):
    corners = [(x - .006, y, z) for x, y, z in (a, b)]
    corners += [(x + .006, y + .005, z) for x, y, z in (b, a)]
    face("Tassel cord", "Tassel thread", corners)
stack("Tassel", cord[-1], [
    (-.053, ring(.016, .014, 16), "Tassel thread"),
    (-.012, ring(.017, .014, 16), "Tassel thread"),
    (.002, ring(.008, .007, 16), "Tassel thread"),
], "Tassel thread")

# Pale blue V-shaped sash with a stitched edge, laid flat in shallow folds.
sash_origin = (.82, .974, .34)


def cloth(u, t):
    x = (u - .5) * .72
    z = -.14 + abs(u - .5) * -.29 + t * .18
    x, z = rotate(x, z, -.25)
    y = .013 + .009 * math.cos(t * math.tau + u * 8) + .021 * abs(u - .5) ** 2
    return sash_origin[0] + x, sash_origin[1] + y, sash_origin[2] + z


for i in range(24):
    a, b = i / 24, (i + 1) / 24
    for lo, hi, material in [
        (0, .055, "Sash seam"), (.055, .25, "Sash satin"),
        (.25, .50, "Sash satin"), (.50, .75, "Sash satin"),
        (.75, .945, "Sash satin"), (.945, 1, "Sash seam"),
    ]:
        face("Blue sash", material, [cloth(a, lo), cloth(a, hi), cloth(b, hi), cloth(b, lo)])

# Class 55 ceremony reference: wide stepped plinth and a slender, flared,
# gold column with narrow horizontal bands, rather than a cup or figurine.
tx, tz = .065, -.48
box("Honors plinth", (tx, .967, tz), (.31, .062, .137), "Trophy base", .006)
box("Honors plinth trim", (tx, 1.025, tz), (.308, .022, .135), "Trophy gold")
box("Honors front plate", (tx, .984, tz + .069), (.272, .028, .007),
    "Trophy highlight", .001)
levels = [(0, outline(.083, .066, .007), "Trophy gold")]
for i in range(8):
    y = .023 + .043 * i
    w = .051 + .026 * (i / 7) ** 2
    levels.extend([
        (y, outline(w, w * .8, .006), "Trophy gold"),
        (y + .004, outline(w + .006, w * .8 + .004, .006), "Trophy highlight"),
        (y + .012, outline(w, w * .8, .006), "Trophy gold"),
    ])
levels.append((.376, outline(.104, .084, .009), "Trophy highlight"))
stack("Honors flared column", (tx, 1.046, tz), levels, "Trophy highlight")


def linear(value):
    return value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4


def export():
    data = bytearray()
    gltf = {
        "asset": {"version": "2.0", "generator": "Gradthon welcome room — Python"},
        "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [],
        "materials": [], "accessors": [], "bufferViews": [],
    }

    def append(collection, item):
        gltf[collection].append(item)
        return len(gltf[collection]) - 1

    def view(raw, target=None):
        data.extend(b"\0" * (-len(data) % 4))
        entry = {"buffer": 0, "byteOffset": len(data), "byteLength": len(raw)}
        if target:
            entry["target"] = target
        data.extend(raw)
        return append("bufferViews", entry)

    def accessor(values, kind, bounds=False):
        raw = b"".join(struct.pack("<" + "f" * len(value), *value) for value in values)
        entry = {"bufferView": view(raw, 34962), "componentType": 5126,
                 "type": kind, "count": len(values)}
        if bounds:
            entry["min"] = [min(axis) for axis in zip(*values)]
            entry["max"] = [max(axis) for axis in zip(*values)]
        return append("accessors", entry)

    gltf["images"] = [{"bufferView": view(PHOTO.read_bytes()), "mimeType": "image/jpeg"}]
    gltf["textures"] = [{"source": 0}]
    material_indices = {}
    for material, (rgb, metal, roughness) in PALETTE.items():
        color = [linear(int(rgb[i:i + 2], 16) / 255) for i in (0, 2, 4)]
        pbr = {"baseColorFactor": [*color, 1], "metallicFactor": metal,
               "roughnessFactor": roughness}
        if material == "Ink":
            pbr["baseColorTexture"] = {"index": 0}
        material_indices[material] = append("materials", {
            "name": material, "pbrMetallicRoughness": pbr, "doubleSided": material not in ("Ink", "Map cover ink"),
        })

    grouped = defaultdict(list)
    for (name, material), triangles in surfaces.items():
        positions, normals, uvs = [], [], []
        for (a, b, c), tex in triangles:
            ab = [fi - ai for ai, fi in zip(a, b)]
            ac = [fi - ai for ai, fi in zip(a, c)]
            nx, ny, nz = (ab[1]*ac[2] - ab[2]*ac[1], ab[2]*ac[0] - ab[0]*ac[2],
                          ab[0]*ac[1] - ab[1]*ac[0])
            length = math.sqrt(nx * nx + ny * ny + nz * nz) or 1
            if name in FOLDING_LEAF:
                positions.extend(tuple(value - axis for value, axis in zip(point, HINGE))
                                 for point in (a, b, c))
            else:
                positions.extend((a, b, c))
            normals.extend([(nx / length, ny / length, nz / length)] * 3)
            if tex:
                uvs.extend(tex)
        attributes = {"POSITION": accessor(positions, "VEC3", True),
                      "NORMAL": accessor(normals, "VEC3")}
        if uvs:
            attributes["TEXCOORD_0"] = accessor(uvs, "VEC2")
        grouped[name].append({"attributes": attributes, "material": material_indices[material]})

    closed = (math.pi - .025) / 2
    hinge = {"name": "MapFold", "translation": HINGE, "children": [],
             "rotation": [0, 0, math.sin(closed), math.cos(closed)]}
    gltf["scenes"][0]["nodes"].append(append("nodes", hinge))
    for name, primitives in grouped.items():
        mesh = append("meshes", {"name": name, "primitives": primitives})
        node = append("nodes", {"name": name, "mesh": mesh})
        if name in FOLDING_LEAF:
            hinge["children"].append(node)
        else:
            gltf["scenes"][0]["nodes"].append(node)

    data.extend(b"\0" * (-len(data) % 4))
    gltf["buffers"] = [{"byteLength": len(data)}]
    manifest = json.dumps(gltf, separators=(",", ":")).encode()
    manifest += b" " * (-len(manifest) % 4)
    header = struct.pack("<4sII", b"glTF", 2, 12 + 16 + len(manifest) + len(data))
    DESTINATION.parent.mkdir(parents=True, exist_ok=True)
    DESTINATION.write_bytes(header + struct.pack("<I4s", len(manifest), b"JSON") +
                            manifest + struct.pack("<I4s", len(data), b"BIN\0") + data)


if __name__ == "__main__":
    export()
