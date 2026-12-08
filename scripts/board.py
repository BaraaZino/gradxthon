"""Bakes the campus map board for the parking and bus stations into src/data/board.json.

It reads OpenStreetMap data for the area and src/data/transport.json, and writes the base map (buildings with
their numbers, roads, lawns, car parks), each lot's shapes, and each bus line fitted onto the real roads with its stops on it.

After editing transport.json, run:
  npm run map
It uses the map data saved in scripts/campus.osm.gz (OpenStreetMap, 8 December 2026), so it needs no download and
gives the same map every time. To refresh that data, which may move roads and buildings a little:
  curl -A campus-map 'https://api.openstreetmap.org/api/0.6/map?bbox=50.135,26.296,50.162,26.320' | gzip -9 > scripts/campus.osm.gz
Another file can be given instead: python3 scripts/board.py campus.osm

Coordinates are metres from the board's centre: x runs east, z runs south.
Map data © OpenStreetMap contributors, under the Open Database License.
"""

import gzip
import heapq
import json
import math
import re
import sys
import xml.etree.ElementTree as ET

MARGIN = 120  # Metres of map shown around the places the board marks.
ROADS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service', 'pedestrian']
GREEN = {'park', 'pitch', 'garden', 'grass', 'recreation_ground', 'track'}
# Buses keep to main roads: a side road must be this many metres nearer than a main road to win the line.
SIDE_ROAD = {'service': 16, 'pedestrian': 20, 'residential': 6, 'unclassified': 4}
NUMBER = re.compile(r'(?:building|مبنى|عمارة)\s*#?\s*(\d+)', re.IGNORECASE)

transport = json.load(open('src/data/transport.json'))
groups = [transport[group] for group in ('ذكر', 'أنثى')]
marked = [(transport[place]['lat'], transport[place]['lon']) for place in ('gate', 'gather')]
for group in groups:
    marked += [(lat, lon) for lot in group['lots'] for lat, lon in (lot['outline'] or [lot['pin']])]
    for line in group['lines']:
        marked += [tuple(point) for point in line['path']] + [(line['dropoff']['lat'], line['dropoff']['lon'])]

# The board's centre stays put, whatever transport.json adds: the stadium scenes place the stadium and Building 54 from it
# (BOARD_TO_STADIUM in src/lib/campusCoord.ts). Moving it would shift them off their roads.
lat0, lon0 = 26.305906, 50.147306
east = math.cos(math.radians(lat0)) * 111320
south = 110540


def metres(lat, lon):
    return round((lon - lon0) * east), round((lat0 - lat) * south)


xs, zs = zip(*(metres(lat, lon) for lat, lon in marked))
half = max(max(map(abs, xs)), max(map(abs, zs))) + MARGIN
inside = lambda x, z: abs(x) <= half and abs(z) <= half

source = sys.argv[1] if len(sys.argv) > 1 else 'scripts/campus.osm.gz'
with (gzip.open if source.endswith('.gz') else open)(source, 'rb') as osm:
    root = ET.parse(osm).getroot()
nodes = {n.get('id'): metres(float(n.get('lat')), float(n.get('lon'))) for n in root.iter('node')}
buildings, roads, greens, parkings = [], [], [], []
links = {}  # Which road nodes touch which, for the walks from the buses.
segments = []  # Every drawn road as (start, end, road number), for laying bus lines onto the roads.

for way in root.iter('way'):
    tags = {t.get('k'): t.get('v') for t in way.iter('tag')}
    refs = [n.get('ref') for n in way.iter('nd') if n.get('ref') in nodes]
    if len(refs) < 2:
        continue
    points = [nodes[r] for r in refs]
    closed = refs[0] == refs[-1]
    if 'building' in tags and closed:
        ring = points[:-1]
        cx, cz = sum(x for x, _ in ring) / len(ring), sum(z for _, z in ring) / len(ring)
        if inside(cx, cz):
            found = NUMBER.search(f"{tags.get('name', '')} {tags.get('name:en', '')}")
            number = int(found.group(1)) if found else int(tags['addr:housenumber']) if tags.get('addr:housenumber', '').isdigit() else 0
            buildings.append([number, *[c for p in ring for c in p]])
    elif closed and tags.get('amenity') == 'parking':
        if any(inside(x, z) for x, z in points):
            parkings.append([c for p in points[:-1] for c in p])
    elif closed and (tags.get('leisure') in GREEN or tags.get('landuse') in GREEN):
        if any(inside(x, z) for x, z in points):
            greens.append([c for p in points[:-1] for c in p])
    elif tags.get('highway', '').removesuffix('_link') in ROADS:
        kind = tags['highway'].removesuffix('_link')
        if any(inside(x, z) for x, z in points):
            roads.append([ROADS.index(kind), *[c for p in points for c in p]])
            if kind != 'motorway':
                segments += [(a, b, len(roads), SIDE_ROAD.get(kind, 0)) for a, b in zip(points, points[1:])]
        if kind != 'motorway':
            for a, b in zip(refs, refs[1:]):
                links.setdefault(a, []).append(b)
                links.setdefault(b, []).append(a)


def inside_polygon(x, z, polygon):
    hit = False
    for (x1, z1), (x2, z2) in zip(polygon, polygon[-1:] + polygon[:-1]):
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1:
            hit = not hit
    return hit


def snap(traced):
    """The shapes on the map that a traced lot really covers: most of the lot lies on them, or they lie wholly in it.

    A lot is highlighted by those whole shapes, so its tint lines up with what the map draws. A lot over open ground
    keeps its traced outline.
    """
    xs, zs = [x for x, _ in traced], [z for _, z in traced]
    samples = [(x, z) for x in range(int(min(xs)), int(max(xs)) + 1, SAMPLE) for z in range(int(min(zs)), int(max(zs)) + 1, SAMPLE)]
    lot = [(x, z) for x, z in samples if inside_polygon(x, z, traced)]
    chosen = []
    for shape in shapes:
        sx, sz = [x for x, _ in shape], [z for _, z in shape]
        if max(sx) < min(xs) or min(sx) > max(xs) or max(sz) < min(zs) or min(sz) > max(zs):
            continue
        shared = sum(1 for x, z in lot if inside_polygon(x, z, shape))
        own = sum(1 for x in range(int(min(sx)), int(max(sx)) + 1, SAMPLE) for z in range(int(min(sz)), int(max(sz)) + 1, SAMPLE) if inside_polygon(x, z, shape))
        if lot and own and (shared / len(lot) >= MOSTLY_ON or (shared / own >= WHOLLY_IN and own * SAMPLE * SAMPLE < SMALL)):
            chosen.append(shape)
    return chosen or [traced]


SAMPLE = 2  # Metres between the points that measure overlaps.
MOSTLY_ON = 0.2  # A shape holding this share of a lot is the lot.
WHOLLY_IN = 0.8  # A small shape this much inside a lot belongs to it.
SMALL = 2500  # Square metres.
shapes = [list(zip(b[1::2], b[2::2])) for b in buildings] + [list(zip(p[0::2], p[1::2])) for p in parkings]

lots = {}
for name, group in (('ذكر', groups[0]), ('أنثى', groups[1])):
    lots[name] = []
    for lot in group['lots']:
        traced = [metres(lat, lon) for lat, lon in lot['outline']] if lot['outline'] else None
        # A very large lot, like the schools parking, is a whole area on the official map: it keeps its outline.
        if not traced:
            outlines = []
        elif lot.get('exact'):
            outlines = [traced]
        else:
            outlines = [traced] if len(snapped := snap(traced)) > 4 else snapped
        lots[name].append({'name': lot['name'], 'pin': list(metres(*lot['pin'])), 'outlines': [[c for p in o for c in p] for o in outlines]})

def nearest_on(point, line):
    """The closest point to `point` on a polyline, and how far it is."""
    best, gap = line[0], math.inf
    for (ax, az), (bx, bz) in zip(line, line[1:]):
        length = (bx - ax) ** 2 + (bz - az) ** 2
        t = 0 if not length else max(0, min(1, ((point[0] - ax) * (bx - ax) + (point[1] - az) * (bz - az)) / length))
        candidate = (ax + t * (bx - ax), az + t * (bz - az))
        if (distance := math.dist(point, candidate)) < gap:
            best, gap = candidate, distance
    return best, gap


def nearest_node(point):
    return min(links, key=lambda node: math.dist(nodes[node], point))


def along_roads(start, end):
    """The shortest way along the roads from start to end."""
    first, last = nearest_node(start), nearest_node(end)
    reached, previous, queue = {first: 0}, {}, [(0, first)]
    while queue:
        spent, node = heapq.heappop(queue)
        if node == last:
            break
        if spent > reached[node]:
            continue
        for following in links[node]:
            total = spent + math.dist(nodes[node], nodes[following])
            if total < reached.get(following, math.inf):
                reached[following], previous[following] = total, node
                heapq.heappush(queue, (total, following))
    way = [last]
    while way[-1] != first:
        way.append(previous[way[-1]])
    return [nodes[n] for n in reversed(way)]


SNAP = 25  # Metres within which a bus line is moved onto a road.
MAIN_SNAP = 70  # The same for a line that keeps to main roads, whose official drawing may sit further off.
STAY = 8  # Metres a nearer road must win by before the line leaves the road it is on.
STEP = 4  # Metres between the points of a line as it is laid onto the roads.
flat = lambda points: [round(c, 1) for p in points for c in p]


def onto_roads(traced, main_only=False):
    """The official line laid onto the drawn roads, and the stretches with no road near, which get a road drawn for them.

    Each point moves to the nearest road within SNAP, keeping to the road it was on unless another is clearly nearer,
    so the line follows one road instead of hopping between neighbours. A main-road line only takes main roads,
    and reaches further for them.
    """
    reach = MAIN_SNAP if main_only else SNAP
    dense = [traced[0]]
    for a, b in zip(traced, traced[1:]):
        n = max(1, int(math.dist(a, b) / STEP))
        dense += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(1, n + 1)]
    laid, bare, stretch, current = [], [], [], None
    for point in dense:
        options = []
        for a, b, road, detour in segments:
            if main_only and detour:
                continue
            if min(a[0], b[0]) - reach <= point[0] <= max(a[0], b[0]) + reach and min(a[1], b[1]) - reach <= point[1] <= max(a[1], b[1]) + reach:
                spot, gap = nearest_on(point, [a, b])
                if gap <= reach:
                    options.append((gap + detour, road, spot))
        if options:
            best = min(options)
            same = [option for option in options if option[1] == current]
            gap, current, spot = min(same) if same and min(same)[0] <= best[0] + STAY else best
            laid.append(spot)
            if len(stretch) > 1:
                bare.append(stretch)
            stretch = []
        else:
            laid.append(point)
            stretch.append(point)
            current = None
    if len(stretch) > 1:
        bare.append(stretch)
    return [p for i, p in enumerate(laid) if not i or math.dist(p, laid[i - 1]) > 0.5], bare


lines, walks, missing = {}, {}, []
gather = metres(transport['gather']['lat'], transport['gather']['lon'])
for name, group in (('ذكر', groups[0]), ('أنثى', groups[1])):
    lines[name], walks[name] = [], []
    for line in group['lines']:
        traced = [metres(lat, lon) for lat, lon in line['path']]
        dropoff = metres(line['dropoff']['lat'], line['dropoff']['lon'])
        path, bare = onto_roads(traced, line.get('roads') == 'main')
        missing += [flat(stretch) for stretch in bare]
        # The line ends at the drop-off itself, and the stops stay exactly where the official map puts them.
        path.append(dropoff)
        stops = [{'label': stop['label'], 'at': [round(c, 1) for c in metres(stop['lat'], stop['lon'])]} for stop in line['stops']]
        lines[name].append({'path': flat(path), 'stops': stops, 'dropoff': {'label': line['dropoff']['label'], 'at': [round(c, 1) for c in dropoff]}})
        # The walk from where the bus stops to the gathering building, along the roads too.
        walk = flat(along_roads(path[-1], gather))
        if walk not in walks[name]:
            walks[name].append(walk)

board = {
    'attribution': '© OpenStreetMap contributors',
    'origin': [round(lat0, 6), round(lon0, 6)],
    'half': half,
    'buildings': buildings,
    'roadClasses': ROADS,
    'roads': roads,
    'greens': greens,
    'parkings': parkings,
    'lots': lots,
    'routes': lines,
    'walks': walks,
    # Roads the official map's buses use that the map data lacks, drawn so the lines still run on a road.
    'missingRoads': missing,
}
with open('src/data/board.json', 'w') as out:
    json.dump(board, out, separators=(',', ':'), ensure_ascii=False)
print(f'{len(buildings)} buildings ({sum(1 for b in buildings if b[0])} numbered), {len(roads)} roads, {len(greens)} lawns, {len(parkings)} car parks, half size {half} m')
