import { collegeByCode, meta, shortCollegeName, transport } from './data';
import { categoryOf, marchOrder } from './seating';
import { formatDay, formatTime, fromRiyadh } from './time';
import type { GenderDetails, Profile, Station } from './types';

/** One answer on a station card, such as "your lot: P71". */
export interface Fact {
  label: string;
  value: string;
  detail?: string;
  /** For an answer with several parts, such as ten car parks: the parts, shown one by one. */
  list?: string[];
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

/** Facts that need more than the station's own text. Each is used only when its station is shown. */
const PERSONAL_FACTS: Record<string, (profile: Profile, station: Station) => Fact[]> = {
  'gown-schedule': ({ graduate, gender }, station) => {
    const window = (gender === 'ذكر' ? station.male : station.female)?.window;
    if (!graduate) return [];
    const hours = window?.split('، ').at(-1);
    return [{ label: 'يوم استلامك', value: formatDay(fromRiyadh(graduate.gown_pickup_date)), detail: hours }];
  },
  parking: ({ gender }) => {
    const lots = transport[gender].lots.map(({ name }) => name);
    return [{ label: 'مواقفك', value: lots.join('، '), list: lots }];
  },
  buses: ({ gender }) => {
    // "محطة مواقف 64" reads as "مواقف 64" next to its neighbours.
    const stops = transport[gender].lines.flatMap(({ stops }) => stops.map(({ label }) => label.replace('محطة مواقف', 'مواقف')));
    return [{ label: 'محطات الركوب', value: stops.join('، '), list: stops }, gatherFact('التجمع بعد النزول')];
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
