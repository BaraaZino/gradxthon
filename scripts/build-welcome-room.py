"""Build the room's tabletop and regalia as a Blender-importable glTF.

Run from any directory with Python 3. The paper texture is an oblique
orthographic capture of the site's existing Three.js world; the browser shows
it faintly, so the map reads as a hint of the campus rather than a picture.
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
    "Paper": ("e8c78c", 0.0, 0.93),
    "Ink": ("e2e2e2", 0.0, 1.0),
    "Mortarboard cloth": ("15171d", 0.0, 0.8),
    # KFUPM brand colours (globals.css): green #009767, gold #f0ba4f, turquoise #115f66.
    "Tassel thread": ("f0ba4f", 0.15, 0.55),
    "Trophy gold": ("d9a83e", 0.85, 0.24),
    "Trophy highlight": ("f0ba4f", 0.8, 0.2),
    "Trophy base": ("1d2224", 0.1, 0.4),
    "Honour plate": ("115f66", 0.2, 0.35),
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


# A small walnut table with an apron and tapered legs, just big enough for the four things on it.
TABLE_WIDTH, TABLE_DEPTH = 1.80, 1.20
for x in (-(TABLE_WIDTH / 2 - .15), TABLE_WIDTH / 2 - .15):
    for z in (-(TABLE_DEPTH / 2 - .14), TABLE_DEPTH / 2 - .14):
        stack("Table legs", (x, 0, z), [
            (0, outline(.084, .084, .006), "Walnut edge"),
            (.10, outline(.091, .091, .006), "Walnut"),
            (.85, outline(.132, .132, .008), "Walnut"),
        ], "Walnut")
for z in (-(TABLE_DEPTH / 2 - .12), TABLE_DEPTH / 2 - .12):
    box("Apron", (0, .75, z), (TABLE_WIDTH - .22, .14, .085), "Walnut edge")
for x in (-(TABLE_WIDTH / 2 - .13), TABLE_WIDTH / 2 - .13):
    box("Apron", (x, .75, 0), (.085, .14, TABLE_DEPTH - .29), "Walnut edge")
box("Tabletop", (0, .87, 0), (TABLE_WIDTH, .097, TABLE_DEPTH), "Walnut", .016,
    edge="Walnut end grain")

# A single textured sheet at rest. Extra rows along its depth let the browser
# curl it into a scroll while preserving the printed map's UV coordinates.
PAPER_WIDTH, PAPER_DEPTH = .80, .52
PAPER_X, PAPER_Z = -.42, .18
# The printed capture is wider than the sheet, so its sides are trimmed to keep the campus in proportion.
PRINT_CROP = ((PAPER_WIDTH * .95) / (PAPER_DEPTH * .91)) / (1440 / 740)


def sheet(u, v, offset=0):
    feather = (math.sin(v * 52) + math.cos(v * 91)) * .0025
    x = (u - .5) * PAPER_WIDTH + feather * (u ** 9 - (1 - u) ** 9)
    z = (v - .5) * PAPER_DEPTH
    waves = .003 * math.cos(u * math.tau * 2) * math.sin(v * math.pi)
    curl = .015 * u ** 8 * v ** 5 + .010 * (1 - u) ** 7 * (1 - v) ** 4
    return PAPER_X + x, .976 + waves + curl + offset, PAPER_Z + z


for j in range(64):
    for i in range(12):
        uvs = [(i / 12, j / 64), (i / 12, (j + 1) / 64),
               ((i + 1) / 12, (j + 1) / 64), ((i + 1) / 12, j / 64)]
        face("ScrollPaper", "Paper", [sheet(*point) for point in uvs])
        area = [(.025 + u * .95, .045 + v * .91) for u, v in uvs]
        a, b, c, d = [sheet(u, v, .002) for u, v in area]
        tex = [(.5 + (u - .5) * PRINT_CROP, v) for u, v in uvs]
        triangle("ScrollPrint", "Ink", a, b, c, tex[:3])
        triangle("ScrollPrint", "Ink", a, c, d, [tex[0], tex[2], tex[3]])

# KFUPM mortarboard: black cap, with the tassel and button in KFUPM gold.
cap = (.48, .967, -.2)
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

# First-honour trophy, after the Class 55 ceremony: a stepped dark plinth with a
# turquoise front plate, and a slender flared gold column with narrow bands.
tx, tz = -.2, -.36
box("Honors plinth", (tx, .967, tz), (.31, .062, .137), "Trophy base", .006)
box("Honors plinth trim", (tx, 1.025, tz), (.308, .022, .135), "Trophy gold")
box("Honors front plate", (tx, .978, tz + .069), (.25, .04, .007),
    "Honour plate", .001)
box("Honors plate rule", (tx, .996, tz + .0735), (.17, .004, .002), "Trophy highlight", .0005)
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
            "name": material, "pbrMetallicRoughness": pbr, "doubleSided": material != "Ink",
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
            positions.extend((a, b, c))
            normals.extend([(nx / length, ny / length, nz / length)] * 3)
            if tex:
                uvs.extend(tex)
        attributes = {"POSITION": accessor(positions, "VEC3", True),
                      "NORMAL": accessor(normals, "VEC3")}
        if uvs:
            attributes["TEXCOORD_0"] = accessor(uvs, "VEC2")
        grouped[name].append({"attributes": attributes, "material": material_indices[material]})

    for name, primitives in grouped.items():
        mesh = append("meshes", {"name": name, "primitives": primitives})
        node = append("nodes", {"name": name, "mesh": mesh})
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
