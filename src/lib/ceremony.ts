// The data layer. Everything the journey shows comes from the JSON files in src/data:
// stations.json and graduates.json are the track pack's files as supplied; ceremony.json holds the
// seating counts, procession order and college colours from the technical-track guide.
import ceremonyJson from '@/data/ceremony.json';
import graduatesJson from '@/data/graduates.json';
import stationsJson from '@/data/stations.json';
import enJson from '@/data/en.json';

export type Graduate = (typeof graduatesJson)[number];
export type GroupCode = 'MB' | 'MG' | 'FB' | 'FG';
export type College = { code: string; name: string; short: string; color: string };
export type Station = (typeof stationsJson.stations)[number];

export const graduates: Graduate[] = graduatesJson;
export const meta = stationsJson.meta;
export const ceremony = ceremonyJson;
export const seatingCounts = ceremonyJson.seating.counts as Record<string, Record<GroupCode, number>>;

// full names come from the graduate records, short names and colours from ceremony.json
export const colleges: College[] = ceremonyJson.colleges.map((c) => ({
  ...c,
  name: graduates.find((g) => g.college_code === c.code)?.college ?? c.short,
}));
export const collegeBy = (code: string) => colleges.find((c) => c.code === code) ?? colleges[0];
export const station = (id: string) => stationsJson.stations.find((s) => s.id === id)!;

export const zoneGroup = (zone: string) => zone.split('-')[1] as GroupCode;
export const isFemale = (g: Graduate) => zoneGroup(g.seat_zone).startsWith('F');

/** The graduate's procession group, their college's place in it, and who walks ahead and behind. */
export function marchFor(g: Graduate) {
  const m = ceremonyJson.march.find((x) => x.group === g.march_group) ?? ceremonyJson.march[0];
  const size = (code: string) => m.zones.reduce((n, z) => n + seatingCounts[code][z as GroupCode], 0);
  const index = Math.max(0, g.college_order_in_march - 1);
  return {
    group: m.group,
    flags: m.flags,
    index,
    lineup: m.order.map((code) => ({ ...collegeBy(code), count: size(code) })),
    total: m.order.reduce((n, code) => n + size(code), 0),
    ahead: m.order[index - 1] ? collegeBy(m.order[index - 1]) : null,
    behind: m.order[index + 1] ? collegeBy(m.order[index + 1]) : null,
  };
}

/** "البوابة الشرقية (3)" → 3 */
export const gateNumber = (label: string) => Number(label.match(/\((\d+)\)/)?.[1] ?? 3);
export const exitIndex = (label: string) => Math.max(0, meta.stadium_exits.indexOf(label));

const AR = new Intl.NumberFormat('ar-EG', { useGrouping: true });
export const ar = (n: number) => AR.format(n);
/** Arabic-Indic digits inside free text, e.g. "البوابة الشرقية (3)" */
export const arText = (s: string) => s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/* ---------- English: en.json overlays the Arabic data, which stays the source of ids, dates and counts ---------- */

export type Lang = 'ar' | 'en';
const en = enJson as typeof enJson & {
  stations: Record<string, typeof enJson.stations.seating>;
  colleges: Record<string, { name: string; short: string }>;
  names: Record<string, string>; degrees: Record<string, string>; majors: Record<string, string>;
  march: Record<string, { group: string; flags: string }>; meta: { gates: Record<string, string> };
};
export const englishNote = en.meta.note;
export const englishVenue = en.meta.venue;

/** numbers and digits inside text, in the language's digits */
export const num = (n: number, lang: Lang) => (lang === 'ar' ? ar(n) : String(n));
export const digits = (s: string, lang: Lang) => (lang === 'ar' ? arText(s) : s);

export const stations = stationsJson.stations;
/** a station's text in the chosen language */
export function stationText(id: string, lang: Lang) {
  const s = station(id);
  if (lang === 'en') return en.stations[id];
  return { phase: s.phase, title: s.title, question: s.question, summary: s.summary, steps: s.steps, location: s.location, deadline: s.next_deadline?.label ?? '' };
}

export const collegeShort = (code: string, lang: Lang) => (lang === 'en' ? en.colleges[code].short : collegeBy(code).short);
export const groupLabel = (code: GroupCode, lang: Lang) => (lang === 'en' ? en.groups[code] : ceremonyJson.groups[code].label);
export const gateText = (label: string, lang: Lang) => (lang === 'en' ? `${en.meta.gates[gateNumber(label)]} (${gateNumber(label)})` : arText(label));
export const exitText = (label: string, lang: Lang) => (lang === 'en' ? en.meta.exits[exitIndex(label)] : label);
export const exitName = (i: number, lang: Lang) => (lang === 'en' ? en.meta.exits[i] : meta.stadium_exits[i]);
export const marchText = (group: string, flags: string, lang: Lang) => (lang === 'en' ? en.march[group] : { group, flags });

/** the graduate's record as shown on screen */
export function graduateText(g: Graduate, lang: Lang) {
  if (lang === 'ar') return { name: g.name, college: g.college, degree: g.degree, major: g.major, gate: arText(g.stadium_gate), exit: g.stadium_exit };
  return {
    name: g.name.split(' ').map((w) => en.names[w] ?? w).join(' '),
    college: en.colleges[g.college_code].name,
    degree: en.degrees[g.degree] ?? g.degree,
    major: en.majors[g.major] ?? g.major,
    gate: gateText(g.stadium_gate, lang),
    exit: exitText(g.stadium_exit, lang),
  };
}
export const collegeName = (code: string, lang: Lang) => (lang === 'en' ? en.colleges[code].name : collegeBy(code).name);
