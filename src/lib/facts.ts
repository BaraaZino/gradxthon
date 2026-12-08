import { collegeByCode, meta, shortCollegeName, transport } from './data';
import { categoryOf, marchOrder } from './seating';
import { formatDay, formatTime, fromRiyadh } from './time';
import type { Gender, GenderDetails, Profile, Station } from './types';

/** One answer on a station card, such as "your lot: P71". */
export interface Fact {
  label: string;
  value: string;
  detail?: string;
  /** Car parks or bus stops, each shown as a tag that opens it in Google Maps. */
  places?: Place[];
}

const GENDER_LABELS: [keyof GenderDetails, string][] = [
  ['window', 'موعد الاستلام'],
  ['location', 'مكان الاستلام'],
  ['parking', 'الموقف'],
  ['pickup', 'محطة الركوب'],
  ['stadium_gate', 'البوابة'],
  ['exit', 'المخرج'],
];

/** The data puts a short name first in some values: "P71 للطلاب…", "مبنى 54، غرفة 004", "مخرج الخريجات، الجهة اليمنى…". */
function splitValue(value: string) {
  const [, short, rest] = value.match(/^(P\d+) (.+)$/) ?? value.match(/^((?:مبنى|مخرج) [^،]+)، (.+)$/) ?? [];
  return short ? { value: short, detail: rest } : { value };
}

function genderFacts(details: GenderDetails | null, group?: string): Fact[] {
  if (!details) return [];
  return GENDER_LABELS.flatMap(([key, label]) => {
    const value = details[key];
    return typeof value === 'string' ? [{ label: group ? `${label}: ${group}` : label, ...splitValue(value) }] : [];
  });
}

function marchFact(profile: Profile): Fact {
  const order = marchOrder(categoryOf(profile));
  const index = order.findIndex((college) => college.code === profile.collegeCode);
  const name = (i: number) => shortCollegeName(order[i].name);
  const neighbours = [index > 0 && `قبلكم ${name(index - 1)}`, index < order.length - 1 && `بعدكم ${name(index + 1)}`];
  return {
    label: 'ترتيب كليتك في المسيرة',
    value: `${index + 1} من ${order.length}`,
    detail: neighbours.filter(Boolean).join('، '),
  };
}

const gatherFact = (label: string): Fact => ({ label, value: `مبنى ${transport.gather.building}` });

/** A place marked on the campus map, named as its marker is. */
export interface Place {
  label: string;
  lat: number;
  lon: number;
}

const lotPlace = ({ name, pin: [lat, lon] }: { name: string; pin: number[] }): Place => ({ label: `مواقف ${name}`, lat, lon });

/** The places a station's map marks for this graduate, each of which opens in Google Maps: the car parks, or the bus stops. */
export function placesOn(stationId: string, gender: Gender): Place[] {
  if (stationId === 'parking') return transport[gender].lots.map(lotPlace);
  if (stationId === 'buses') return transport[gender].lines.flatMap(({ stops }) => stops);
  return [];
}

/** Straight-line distance in metres, close enough across a campus. */
function metresBetween(a: Place, b: Place) {
  const north = (a.lat - b.lat) * 111_320;
  const east = (a.lon - b.lon) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(north, east);
}

/** A bus stop: its line, where the bus drops you and where you walk then. */
function stopFacts(gender: Gender, label: string) {
  for (const line of transport[gender].lines) {
    const at = line.stops.findIndex((stop) => stop.label === label);
    if (at === -1) continue;
    const place = line.stops[at];
    const facts: Fact[] = [
      { label: 'محطة الركوب', value: place.label, detail: line.stops.length > 1 ? `${line.name}، المحطة ${at + 1} من ${line.stops.length}` : line.name },
      { label: 'تنزل الحافلة عند', value: line.dropoff.label },
      gatherFact('ثم امشِ إلى'),
    ];
    return { place, facts };
  }
  return null;
}

/** A car park: the bus stop nearest to it, and where that bus drops you. */
function lotFacts(gender: Gender, label: string) {
  const lot = transport[gender].lots.find((lot) => lotPlace(lot).label === label);
  if (!lot) return null;
  const place = lotPlace(lot);
  const [nearest] = transport[gender].lines
    .flatMap((line) => line.stops.map((stop) => ({ line, stop, metres: metresBetween(place, stop) })))
    .sort((a, b) => a.metres - b.metres);
  const facts: Fact[] = [
    { label: 'الموقف', value: place.label },
    { label: 'أقرب محطة حافلات', value: nearest.stop.label, detail: `على بعد نحو ${Math.round(nearest.metres / 10) * 10} م، ${nearest.line.name}` },
    { label: 'تنزل الحافلة عند', value: nearest.line.dropoff.label },
  ];
  return { place, facts };
}

/** What a station's card says about a place picked on its map. Null when nothing of this station's is picked. */
export function pickedFacts(stationId: string, gender: Gender, label: string | undefined) {
  if (!label) return null;
  if (stationId === 'parking') return lotFacts(gender, label);
  if (stationId === 'buses') return stopFacts(gender, label);
  return null;
}

/** Facts that need more than the station's own text. Each is used only when its station is shown. */
const PERSONAL_FACTS: Record<string, (profile: Profile, station: Station) => Fact[]> = {
  'gown-schedule': ({ graduate, gender }, station) => {
    const window = (gender === 'ذكر' ? station.male : station.female)?.window;
    if (!graduate) return [];
    const hours = window?.split('، ').at(-1);
    return [{ label: 'يوم استلامك', value: formatDay(fromRiyadh(graduate.gown_pickup_date)), detail: hours }];
  },
  // Each graduate's own pickup place, from the graduates file; the station's per-gender place covers anyone without one.
  'gown-pickup': ({ graduate }) => (graduate ? [{ label: 'مكان الاستلام', ...splitValue(graduate.gown_pickup_location) }] : []),
  parking: ({ gender }) => {
    // Under "مواقفك", "مواقف 71" needs only its number.
    const lots = placesOn('parking', gender).map((lot) => ({ ...lot, label: lot.label.replace('مواقف ', '') }));
    return [{ label: 'مواقفك', value: lots.map(({ label }) => label).join('، '), places: lots }];
  },
  buses: ({ gender }) => {
    // "محطة مواقف 64" reads as "مواقف 64" next to its neighbours.
    const stops = placesOn('buses', gender).map((stop) => ({ ...stop, label: stop.label.replace('محطة مواقف', 'مواقف') }));
    return [
      { label: 'محطات الركوب', value: stops.map(({ label }) => label).join('، '), places: stops },
      gatherFact('التجمع بعد النزول'),
    ];
  },
  gate: () => [gatherFact('نقطة التجمع')],
  invitations: ({ graduate }) => (graduate ? [{ label: 'عدد دعواتك', value: String(graduate.guest_tickets) }] : []),
  seating: (profile) => {
    const college = collegeByCode(profile.collegeCode);
    const zone = { label: 'منطقتك', value: shortCollegeName(college?.name ?? '') };
    const { graduate } = profile;
    if (!graduate) return [zone];
    return [zone, { label: 'الصف', value: String(graduate.seat_row) }, { label: 'المقعد', value: String(graduate.seat_number) }];
  },
  certificate: (profile) => [marchFact(profile)],
};

/**
 * Here the personal facts stand in for the station's own: your pickup day for the window, your pickup place for your
 * group's, and the campus map's lots and stops for the file's.
 */
const REPLACES_GENDER_FACTS = new Set(['gown-schedule', 'parking', 'buses', 'gown-pickup']);

const ORDINALS = ['أولى', 'ثانية', 'ثالثة', 'رابعة', 'خامسة', 'سادسة', 'سابعة', 'ثامنة'];

/** The station's perk, naming the graduate's own next invitation: with two invitations, a third. */
export function perkFor({ perk }: Station, profile: Profile | null) {
  const tickets = profile?.graduate?.guest_tickets;
  return perk?.replace('{ordinal}', (tickets !== undefined && ORDINALS[tickets]) || 'إضافية');
}

/** The answer to "am I a graduate?", shown on the welcome screen once the student ID is found. */
export function graduateFacts({ graduate }: Profile): Fact[] {
  if (!graduate) return [];
  return [
    { label: `اسمك ضمن خريجي الدفعة ${meta.batch}`, value: graduate.name },
    { label: 'الكلية', value: graduate.college },
    { label: 'الدرجة', value: graduate.degree },
    { label: 'التخصص', value: graduate.major },
  ];
}

function rehearsalFacts(): Fact[] {
  const { date, start, end } = meta.rehearsal;
  const [from, to] = [start, end].map((time) => formatTime(fromRiyadh(`${date}T${time}`)));
  return [{ label: 'الموعد', value: formatDay(fromRiyadh(date)), detail: `من ${from} إلى ${to}` }];
}

export function factsFor(station: Station, profile: Profile | null): Fact[] {
  const personal = profile ? (PERSONAL_FACTS[station.id]?.(profile, station) ?? []) : [];
  const replaced = personal.length > 0 && REPLACES_GENDER_FACTS.has(station.id);
  const byGender = profile
    ? genderFacts(profile.gender === 'ذكر' ? station.male : station.female)
    : [...genderFacts(station.male, 'الخريجون'), ...genderFacts(station.female, 'الخريجات')];
  return [
    ...personal,
    ...(replaced ? [] : byGender),
    ...(station.id === 'rehearsal' ? rehearsalFacts() : []),
    ...(station.location ? [{ label: 'المكان', value: station.location }] : []),
  ];
}
