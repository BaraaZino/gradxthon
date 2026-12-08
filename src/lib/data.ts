import seatingJson from '@/data/seating.json';
import stationsJson from '@/data/stations.json';
import transport from '@/data/transport.json';
import type { College, Gender, JourneyMeta, Profile, Station, WardrobePiece } from './types';

/** The only place the app reads the station, seating and transport files. */
export const meta: JourneyMeta = stationsJson.meta;
export const stations: Station[] = [...(stationsJson.stations as Station[])].sort((a, b) => a.order - b.order);
/** "Am I a graduate?" is answered with the graduate's own record, and it is where their avatar celebrates. */
export const GRADUATE_STATION = 'graduation-status';
/** Where the graduate names a guest for each invitation, and the scene sends each one an invitation. */
export const INVITATIONS_STATION = 'invitations';
export const phases: string[] = [...new Set(stations.map((station) => station.phase))];

/** "Where do I collect it?" steps inside the pickup building, into the gown room, where your locker holds the whole outfit. */
export const GOWN_ROOM_STATION = 'gown-pickup';
const gownRoom = stations.find(({ id }) => id === GOWN_ROOM_STATION);
/** The pieces in this graduate's locker, in order. */
export const wardrobeOf = (gender: Gender): WardrobePiece[] => (gender === 'ذكر' ? gownRoom?.male : gownRoom?.female)?.wardrobe ?? [];
/** Where a piece comes from, said to the graduate: handed over at pickup, or brought from home. */
export const sourceLabel = (source: WardrobePiece['source'], gender: Gender) =>
  source === 'university' ? 'من الجامعة' : gender === 'أنثى' ? 'تحضرينه معك' : 'تحضره معك';

/** The graduates' car parks and buses, the building everyone gathers at and their gate. Both the campus map and the cards use it. */
export { transport };

/** A place in Google Maps: the app on a phone, the website on a laptop. */
export const mapsLink = ({ lat, lon }: { lat: number; lon: number }) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;

export const colleges: College[] = seatingJson.colleges;
export const maxSeatsPerLine = seatingJson.max_seats_per_line;
export const seatsPerRow = seatingJson.seats_per_row;

export const collegeByCode = (code: string) => colleges.find((college) => college.code === code);
/** The satin on this person's gown. Undefined until we know their college. */
export const satinOf = (profile: Profile | null) => (profile ? collegeByCode(profile.collegeCode)?.satin : undefined);
export const shortCollegeName = (name: string) => name.replace(/^كلية /, '');
