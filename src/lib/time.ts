import { meta } from './data';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Riyadh has no daylight saving, so the offset never changes. */
const RIYADH_OFFSET = 3 * HOUR;
const LOCALE = 'ar-SA-u-ca-gregory-nu-latn';

/** Reads a local Riyadh string such as 2027-04-15T20:00 as a timestamp. */
export const fromRiyadh = (local: string) => Date.parse(`${local.length === 10 ? `${local}T00:00` : local}:00Z`) - RIYADH_OFFSET;

/** The inverse: a timestamp as a Riyadh value for datetime-local inputs. */
export const toRiyadhInput = (time: number) => new Date(time + RIYADH_OFFSET).toISOString().slice(0, 16);

const dayFormat = new Intl.DateTimeFormat(LOCALE, { timeZone: meta.timezone, weekday: 'long', day: 'numeric', month: 'long' });
const shortDayFormat = new Intl.DateTimeFormat(LOCALE, { timeZone: meta.timezone, day: 'numeric', month: 'long' });

export const formatDay = (time: number) => dayFormat.format(time).replace('،', '');
export const formatShortDay = (time: number) => shortDayFormat.format(time);

export function formatTime(time: number) {
  const [hours, minutes] = toRiyadhInput(time).slice(11).split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'صباحًا' : 'مساءً'}`;
}

const plural = new Intl.PluralRules('ar');
const UNITS = {
  day: { one: 'يوم', two: 'يومان', few: 'أيام', many: 'يومًا', other: 'يوم' },
  hour: { one: 'ساعة', two: 'ساعتان', few: 'ساعات', many: 'ساعة', other: 'ساعة' },
  minute: { one: 'دقيقة', two: 'دقيقتان', few: 'دقائق', many: 'دقيقة', other: 'دقيقة' },
};

function count(value: number, unit: keyof typeof UNITS) {
  const form = plural.select(value);
  const word = UNITS[unit][form === 'zero' ? 'other' : form];
  return form === 'one' || form === 'two' ? word : `${value} ${word}`;
}

/** Time left as one unit, e.g. "3 أيام". Null once the moment has passed. */
export function timeLeft(now: number, until: number) {
  const left = until - now;
  if (left <= 0) return null;
  if (left >= DAY) return count(Math.floor(left / DAY), 'day');
  if (left >= HOUR) return count(Math.floor(left / HOUR), 'hour');
  return count(Math.max(1, Math.floor(left / MINUTE)), 'minute');
}

export const ceremonyStart = fromRiyadh(`${meta.ceremony.date}T${meta.ceremony.start}`);
