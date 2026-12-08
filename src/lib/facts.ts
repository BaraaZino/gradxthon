import { collegeByCode, meta, shortCollegeName, transport } from './data';
import { categoryOf, marchOrder } from './seating';
import { formatDay, formatTime, fromRiyadh } from './time';
import type { Gender, GenderDetails, Profile, Station } from './types';

/** One answer on a station card, such as "your lot: P71". */
export interface Fact {
  label: string;
  value: string;
  detail?: string;
}

const GENDER_LABELS: [keyof GenderDetails, string][] = [
  ['window', 'موعد الاستلام'],
  ['location', 'مكان الاستلام'],
  ['parking', 'الموقف'],
  ['pickup', 'محطة الركوب'],
  ['stadium_gate', 'البوابة'],
  ['exit', 'المخرج'],
];

/** The data puts a short name first in some values: "P71 للطلاب…", "مبنى 54، غرفة 004". */
function splitValue(value: string) {
  const [, short, rest] = value.match(/^(P\d+) (.+)$/) ?? value.match(/^(مبنى [^،]+)، (.+)$/) ?? [];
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

/** A bus stop picked on the campus map: its name, its line, where the bus drops you and where you walk then. Null for any other marker. */
export function stopFacts(gender: Gender, label: string | undefined) {
  for (const line of transport[gender].lines) {
    const at = line.stops.findIndex((stop) => stop.label === label);
    if (at === -1) continue;
    const stop = line.stops[at];
    const facts: Fact[] = [
      { label: 'محطة الركوب', value: stop.label, detail: line.stops.length > 1 ? `${line.name}، المحطة ${at + 1} من ${line.stops.length}` : line.name },
      { label: 'تنزل الحافلة عند', value: line.dropoff.label },
      gatherFact('ثم امشِ إلى'),
    ];
    return { stop, facts };
  }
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
  parking: ({ gender }) => [{ label: 'مواقفك', value: transport[gender].lots.map(({ name }) => name).join('، ') }],
  buses: ({ gender }, station) => {
    const stops = transport[gender].lines.flatMap(({ stops }) => stops.map(({ label }) => label));
    // "محطة مواقف 64، محطة مواقف 63" reads better as "مواقف 64، 63".
    const value = stops.join('، ').replace('محطة مواقف', 'مواقف').replaceAll('محطة مواقف ', '');
    return [{ label: 'محطات الركوب', value, detail: station.steps[0] }, gatherFact('التجمع بعد النزول')];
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

/** Here the personal facts stand in for the station's own: your pickup day for the window, and the campus map's lots and stops for the file's. */
const REPLACES_GENDER_FACTS = new Set(['gown-schedule', 'parking', 'buses']);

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

/**
 * Drops field names the data mentions in its own text, such as "(gown_pickup_date)", and its sentence on the car parks nearest
 * the stadium, which aren't the graduates' on the campus map.
 */
export const cleanCopy = (text: string) => text.replace(/\s*\([^)]*[a-z]+_[a-z_]+[^)]*\)/g, '').replace(/\s*أقرب المواقف إلى الاستاد[^.]*\./, '');
