import { fromRiyadh } from './time';
import type { Station } from './types';

export type StationStatus = 'upcoming' | 'open' | 'closed';

export function stationStatus(station: Station, now: number): StationStatus {
  if (now < fromRiyadh(station.opens_at)) return 'upcoming';
  return now <= fromRiyadh(station.closes_at) ? 'open' : 'closed';
}

/**
 * The station to open on. Station windows overlap, with up to five open at once, so:
 * 1. ignore stations that come before the last one that closed, so the journey never goes backwards;
 * 2. of the open ones left, take the one that closes first;
 * 3. on a tie, take the later station.
 * With nothing open, it is the next station to open, or the last one when all have closed.
 */
export function currentStationIndex(stations: Station[], now: number) {
  const statuses = stations.map((station) => stationStatus(station, now));
  const lastClosed = statuses.lastIndexOf('closed');
  let best = -1;
  for (let i = lastClosed + 1; i < stations.length; i++) {
    if (statuses[i] !== 'open') continue;
    if (best === -1 || stations[i].closes_at <= stations[best].closes_at) best = i;
  }
  return best !== -1 ? best : Math.min(lastClosed + 1, stations.length - 1);
}
