import seatingJson from '@/data/seating.json';
import stationsJson from '@/data/stations.json';
import type { College, JourneyMeta, Station } from './types';

/** The only place the app reads the station and seating files. */
export const meta: JourneyMeta = stationsJson.meta;
export const stations: Station[] = [...(stationsJson.stations as Station[])].sort((a, b) => a.order - b.order);
export const phases: string[] = [...new Set(stations.map((station) => station.phase))];

export const colleges: College[] = seatingJson.colleges;
export const maxSeatsPerLine = seatingJson.max_seats_per_line;
export const seatsPerRow = seatingJson.seats_per_row;

export const collegeByCode = (code: string) => colleges.find((college) => college.code === code);
export const shortCollegeName = (name: string) => name.replace(/^كلية /, '');
