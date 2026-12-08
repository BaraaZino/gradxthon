/**
 * Checks the data files against each other before a build, so a change in one that the others don't follow stops the
 * deploy with a clear message instead of reaching the site. It only reads files and takes well under a second.
 *
 *   npm run check        any time
 *   npm run build        runs it first
 *
 * Errors stop the build; warnings are printed and the build goes on.
 */
import { readFileSync } from 'node:fs';

const read = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
const board = read('board.json');
const transport = read('transport.json');
const { meta, stations } = read('stations.json');
const graduates = read('mock_graduates.json');
const { colleges } = read('seating.json');

const errors = [];
const warnings = [];

// The map: board.json is made from transport.json by `npm run map`, so every place on it must still be where the file
// puts it. A few metres of rounding are fine.
const TOLERANCE = 3;
const [lat0, lon0] = board.origin;
const onBoard = (lat, lon) => [(lon - lon0) * Math.cos((lat0 * Math.PI) / 180) * 111320, (lat0 - lat) * 110540];
const apart = ([ax, az], [bx, bz]) => Math.hypot(ax - bx, az - bz);
const mapOutOfDate = (what) => errors.push(`The campus map is out of date: ${what}. Run \`npm run map\`, then check the map.`);

for (const gender of ['ذكر', 'أنثى']) {
  const file = transport[gender];
  const drawn = { lots: board.lots[gender], lines: board.routes[gender] };

  const names = (lots) => lots.map(({ name }) => name).join('، ');
  if (names(file.lots) !== names(drawn.lots)) mapOutOfDate(`${gender}: the car parks are ${names(file.lots)}, the map has ${names(drawn.lots)}`);
  else {
    file.lots.forEach(({ name, pin }, i) => {
      if (apart(onBoard(...pin), drawn.lots[i].pin) > TOLERANCE) mapOutOfDate(`${gender}: car park ${name} has moved`);
    });
  }

  if (file.lines.length !== drawn.lines.length) mapOutOfDate(`${gender}: ${file.lines.length} bus lines, the map has ${drawn.lines.length}`);
  else {
    file.lines.forEach((line, i) => {
      const stops = (list) => list.map(({ label }) => label).join('، ');
      const onMap = drawn.lines[i];
      if (stops(line.stops) !== stops(onMap.stops)) mapOutOfDate(`${gender}, ${line.name}: the stops are ${stops(line.stops)}, the map has ${stops(onMap.stops)}`);
      else {
        line.stops.forEach(({ label, lat, lon }, j) => {
          if (apart(onBoard(lat, lon), onMap.stops[j].at) > TOLERANCE) mapOutOfDate(`${gender}, ${line.name}: ${label} has moved`);
        });
      }
      const { dropoff } = line;
      if (dropoff.label !== onMap.dropoff.label || apart(onBoard(dropoff.lat, dropoff.lon), onMap.dropoff.at) > TOLERANCE) {
        mapOutOfDate(`${gender}, ${line.name}: the drop-off ${dropoff.label} has changed`);
      }
    });
  }
}

// The gathering point must sit inside the building the file names, as the map draws it: the map tints that building.
function inside([x, z], flat) {
  let hit = false;
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    const [x1, z1, x2, z2] = [flat[i], flat[i + 1], flat[j], flat[j + 1]];
    if (z1 > z !== z2 > z && x < ((x2 - x1) * (z - z1)) / (z2 - z1) + x1) hit = !hit;
  }
  return hit;
}
const { gather } = transport;
const gatherAt = onBoard(gather.lat, gather.lon);
const under = board.buildings.find(([, ...outline]) => inside(gatherAt, outline));
if (!under) errors.push(`The gathering point (${gather.lat}, ${gather.lon}) is not inside any building on the map. Put it inside building ${gather.building}.`);
else if (under[0] !== gather.building) {
  errors.push(`The gathering point is inside building ${under[0] || 'without a number'} on the map, but transport.json says building ${gather.building}.`);
}
if (!gather.label.includes(String(gather.building))) warnings.push(`The gathering point's label "${gather.label}" does not name building ${gather.building}.`);

// The stations.
const time = (value) => (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(value) ? Date.parse(value) : NaN);
const seen = (values) => values.filter((value, i) => values.indexOf(value) !== i);
for (const id of seen(stations.map(({ id }) => id))) errors.push(`Two stations have the id "${id}".`);
for (const order of seen(stations.map(({ order }) => order))) errors.push(`Two stations have the order ${order}.`);
for (const station of stations) {
  const [opens, closes] = [time(station.opens_at), time(station.closes_at)];
  if (Number.isNaN(opens) || Number.isNaN(closes)) errors.push(`${station.id}: opens_at and closes_at must look like 2027-04-15T20:00.`);
  else if (opens >= closes) errors.push(`${station.id}: it opens (${station.opens_at}) after it closes (${station.closes_at}).`);
  if (station.next_deadline && Number.isNaN(time(station.next_deadline.at))) errors.push(`${station.id}: next_deadline.at must look like 2027-04-15T20:00.`);
  const placeholders = station.perk?.match(/\{[^}]*\}/g) ?? [];
  for (const placeholder of placeholders) if (placeholder !== '{ordinal}') errors.push(`${station.id}: the perk has ${placeholder}; only {ordinal} is filled in.`);
}

// The graduates.
const pickup = stations.find(({ id }) => id === 'gown-pickup');
const codes = new Set(colleges.map(({ code }) => code));
for (const id of seen(graduates.map(({ graduate_id }) => graduate_id))) errors.push(`Two graduates have the graduate_id ${id}.`);
// Sign-in asks which one is you when a student ID matches more than one graduate, so this is only worth knowing.
for (const id of seen(graduates.map(({ student_id }) => student_id))) {
  const names = graduates.filter(({ student_id }) => student_id === id).map(({ name }) => name).join(' and ');
  warnings.push(`${names} share the student_id ${id}; signing in with it asks which one.`);
}
for (const graduate of graduates) {
  const who = `${graduate.graduate_id} (${graduate.name})`;
  if (!['ذكر', 'أنثى'].includes(graduate.gender)) errors.push(`${who}: gender must be ذكر or أنثى.`);
  if (!codes.has(graduate.college_code)) errors.push(`${who}: college_code ${graduate.college_code} is not in seating.json.`);
  else if (!graduate.seat_zone.startsWith(`${graduate.college_code}-`)) errors.push(`${who}: seat_zone ${graduate.seat_zone} is not in college ${graduate.college_code}.`);
  if (!Number.isInteger(graduate.guest_tickets) || graduate.guest_tickets < 1 || graduate.guest_tickets > 7) {
    errors.push(`${who}: guest_tickets must be a whole number from 1 to 7.`);
  }
  const day = time(graduate.gown_pickup_date);
  if (Number.isNaN(day)) errors.push(`${who}: gown_pickup_date must look like 2027-04-04.`);
  else if (pickup && (day < time(pickup.opens_at.slice(0, 10)) || day > time(pickup.closes_at.slice(0, 10)))) {
    warnings.push(`${who}: gown_pickup_date ${graduate.gown_pickup_date} is outside the pickup days, ${pickup.opens_at.slice(0, 10)} to ${pickup.closes_at.slice(0, 10)}.`);
  }
  // The card shows "مبنى 68" large and the rest under it, and the 3D sign takes the number.
  if (!/^مبنى \d+/.test(graduate.gown_pickup_location)) warnings.push(`${who}: gown_pickup_location "${graduate.gown_pickup_location}" does not start with مبنى and a number.`);
  if (meta.stadium_exits && !meta.stadium_exits.includes(graduate.stadium_exit)) warnings.push(`${who}: stadium_exit "${graduate.stadium_exit}" is not one of the stadium's exits.`);
}

for (const warning of warnings) console.warn(`warning: ${warning}`);
for (const error of errors) console.error(`error: ${error}`);
if (errors.length > 0) {
  console.error(`\nData check failed: ${errors.length} error${errors.length === 1 ? '' : 's'}.`);
  process.exit(1);
}
console.log(`Data check passed: ${stations.length} stations, ${graduates.length} graduates, the campus map matches transport.json.`);
