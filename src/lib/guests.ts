'use client';

import { collegeByCode, mapsLink, meta, shortCollegeName, stations } from './data';
import { seatOf } from './seating';
import { guestsStore } from './stores';
import { formatDay, formatTime, fromRiyadh } from './time';
import type { Graduate, Guest, GuestKind, Profile, Station } from './types';

/** The guests' day lives in one station's `guests` block (the walk to the gates). */
export const guestGuide = stations.find((station) => station.guests)?.guests ?? null;
export const guestKinds: GuestKind[] = guestGuide?.stadium_gates ?? [];

const gateOf = (kind: GuestKind) => meta.stadium_gates?.find(({ id }) => id === kind.gate);

/** A gate with its number, as the data writes the graduates' gate: "البوابة الغربية (1)". */
export function gateName(kind: GuestKind) {
  return `${gateOf(kind)?.name ?? 'البوابة'} (${kind.gate})`;
}

/** The gate's pin in Google Maps, when the data has one. */
export function gateLink(kind: GuestKind) {
  const gate = gateOf(kind);
  return gate?.lat !== undefined && gate.lon !== undefined ? mapsLink({ lat: gate.lat, lon: gate.lon }) : null;
}

export const kindOf = (guest: Guest) => guestKinds.find(({ kind }) => kind === guest.kind) ?? guestKinds[0];

/** A guest's name as typed, or their place in the list until they have one. */
export const guestLabel = (guest: Guest, index: number) => guest.name.trim() || `ضيف ${index + 1}`;
export const isNamed = (guest: Guest) => guest.name.trim().length > 0;

/** One row per invitation in the graduate's record: the guests named so far, then empty rows. */
function rowsFor(graduate: Graduate, saved: Record<string, Guest[]> | null) {
  const kept = saved?.[graduate.graduate_id] ?? [];
  return Array.from({ length: graduate.guest_tickets }, (_, i) => kept[i] ?? { name: '', kind: guestKinds[0]?.kind ?? '' });
}

/** The graduate's guests, kept on this device only, and a way to change one of them. */
export function useGuests(graduate: Graduate | null) {
  const saved = guestsStore.use();
  const guests = graduate ? rowsFor(graduate, saved) : [];
  const update = (index: number, change: Partial<Guest>) => {
    if (!graduate) return;
    const all = guestsStore.read() ?? {};
    const rows = rowsFor(graduate, all);
    rows[index] = { ...rows[index], ...change };
    guestsStore.set({ ...all, [graduate.graduate_id]: rows });
  };
  return { guests, update };
}

/** The invitations a station gives on top of the graduate's own, such as one for attending the rehearsal, and the day that station ends. */
export function bonusOf(station: Station) {
  const bonus = station.bonus_invitations;
  const from = bonus && stations.find(({ id }) => id === bonus.for);
  if (!bonus || !from) return null;
  return { count: bonus.count, title: from.title, day: formatDay(fromRiyadh(from.closes_at)) };
}

/** Arabic lists join every item after the first with "و": "معرض الصور، والطعام، والمتاجر". */
export const arabicList = (items: string[]) => items.map((item, i) => (i ? `و${item}` : item)).join('، ');

export interface CardTile {
  icon: 'gate' | 'clock' | 'bus' | 'camera' | 'pin' | 'people';
  label: string;
  value: string;
  detail: string;
  /** Items the detail may shorten to fit, in place of `detail`. */
  items?: string[];
  highlight?: boolean;
}

/** Everything the guest card says, from the station data and the graduate's record. */
export function guestCardContent(profile: Profile, guest: Guest, index: number, station: Station) {
  const graduate = profile.graduate;
  const guide = guestGuide;
  if (!graduate || !guide) return null;
  const kind = kindOf(guest);
  const women = profile.gender === 'أنثى';
  const college = collegeByCode(profile.collegeCode);
  const collegeName = shortCollegeName(college?.name ?? graduate.college);
  const seat = seatOf(profile);
  const ceremony = fromRiyadh(`${meta.ceremony.date}T${meta.ceremony.start}`);
  const year = meta.ceremony.date.slice(0, 4);

  const tiles: CardTile[] = [
    { icon: 'gate', label: 'بوابتك', value: kind ? gateName(kind) : '', detail: kind ? `بوابة ${kind.group}` : '', highlight: true },
    { icon: 'clock', label: 'الوصول', value: `من ${formatTime(fromRiyadh(guide.arrival))}`, detail: meta.ceremony.venue },
    { icon: 'bus', label: 'المواقف والحافلات', value: guide.parking, detail: `الحافلات تنقلكم إلى جوار ${guide.bus_dropoff}` },
    {
      icon: 'camera',
      label: 'قبل الحفل',
      value: guide.activities.where,
      detail: arabicList(guide.activities.items),
      items: guide.activities.items,
    },
    {
      icon: 'pin',
      label: 'أين تجدونني',
      // The seating plan's z grows southwards, from the middle of the field.
      value: seat ? `${seat.z < 0 ? 'شمال' : 'جنوب'} أرض الملعب` : 'أرض الملعب',
      detail: `مع ${women ? 'خريجات' : 'خريجي'} ${collegeName}`,
    },
    { icon: 'people', label: 'بعد الحفل', value: `نلتقي قرب ${guide.meet_after[profile.gender]}`, detail: guide.leaving },
  ];

  const firstName = graduate.name.split(' ')[0];
  return {
    university: meta.university,
    title: ['حفل تخرّج', `الدفعة ${meta.batch}`],
    date: `${formatDay(ceremony)} ${year}`,
    time: formatTime(ceremony),
    to: `إلى ${guestLabel(guest, index)}،`,
    message: 'أتخرّج بعد أيام، ويسعدني حضورك.',
    from: { name: graduate.name, rest: `${graduate.degree} ${graduate.major} · ${college?.name ?? graduate.college}` },
    accent: college?.color ?? '#71b8d4',
    tiles,
    // What the guest must know, without what is only the graduate's to do (attending the rehearsal).
    important: (station.important ?? []).filter((point) => point.for_guests).map((point) => point.text),
    footer: {
      bold: 'هذه البطاقة للتعريف وليست تذكرة دخول.',
      text: `الدخول بالدعوة الرسمية ذات الباركود، وتصلك من ${firstName}.`,
    },
    fileName: `guest-card-${index + 1}.png`,
  };
}

export type GuestCardContent = NonNullable<ReturnType<typeof guestCardContent>>;

/**
 * The WhatsApp message that goes with a guest's card: the ceremony, the guest's gate and its pin in Google Maps. The link
 * sits on a line of its own, so the Arabic around it can't reorder it.
 */
export function guestMessage(profile: Profile, guest: Guest, index: number, station: Station) {
  const content = guestCardContent(profile, guest, index, station);
  const kind = kindOf(guest);
  if (!content || !guestGuide || !kind) return null;
  const pin = gateLink(kind);
  return [
    content.to,
    `أتخرّج بعد أيام، ويسعدني حضورك ${content.title.join(' ')} في ${content.university}.`,
    '',
    `الموعد: ${content.date}، الساعة ${content.time}`,
    `المكان: ${meta.ceremony.venue}`,
    `الاستقبال من ${formatTime(fromRiyadh(guestGuide.arrival))}`,
    `بوابتك: ${gateName(kind)}، بوابة ${kind.group}`,
    ...(pin ? ['موقع البوابة على خرائط Google:', pin] : []),
    '',
    'البطاقة المرفقة للتعريف وليست تذكرة دخول. الدخول بالدعوة الرسمية ذات الباركود، وتصلك مني.',
    profile.graduate?.name ?? '',
  ].join('\n');
}

/** WhatsApp with the message written and no chat chosen, so the graduate picks the guest's chat there. */
export const whatsAppLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
