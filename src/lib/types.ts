export type Gender = 'ذكر' | 'أنثى';
export type Degree = 'بكالوريوس' | 'ماجستير' | 'دكتوراه';
/** Men or women (M/F), bachelor's or graduate studies (B/G). */
export type Category = 'MB' | 'MG' | 'FB' | 'FG';

/** What a graduate wears to the ceremony, piece by piece. Each is drawn in the gown room's locker, in src/components/world/scenes/GownRoom.tsx. */
export type Piece = 'bisht' | 'thobe' | 'ghutra' | 'agal' | 'gown' | 'abaya' | 'hijab' | 'cap' | 'stole';

/** One piece of the dress code, as the gown room's locker shows it: handed over at pickup, or brought from home. */
export interface WardrobePiece {
  id: Piece;
  name: string;
  source: 'university' | 'own';
  note: string;
}

export interface GenderDetails {
  window?: string;
  location?: string;
  dress_code?: string[];
  not_allowed?: string[];
  /** The gown pickup station's pieces, in the locker and in the card: the university's first, then what you bring. */
  wardrobe?: WardrobePiece[];
  parking?: string;
  pickup?: string;
  stadium_gate?: string;
  exit?: string;
}

export interface Station {
  id: string;
  order: number;
  phase: string;
  title: string;
  question: string;
  /** Local Riyadh time without an offset, e.g. 2027-04-15T20:00. */
  opens_at: string;
  closes_at: string;
  summary: string;
  steps: string[];
  /** A reward worth calling out, such as the extra invitation for attending the rehearsal. "{ordinal}" becomes the
   * graduate's next invitation as a word, such as ثالثة. */
  perk?: string;
  male: GenderDetails | null;
  female: GenderDetails | null;
  location: string;
  bring: string[];
  rules?: string[];
  note?: string;
  next_deadline: { label: string; at: string } | null;
  links: { label: string; url: string }[];
  /** Invitations earned on top of guest_tickets, and the station that earns them. */
  bonus_invitations?: { count: number; for: string };
  /** The points a station's card lists under "معلومات مهمة". Those marked for_guests go on the guests' cards too. */
  important?: { text: string; for_guests?: boolean }[];
  /** Where the graduate's guests come in, for the walk to the gate. */
  guests?: GuestGuide;
}

/** One kind of guest, and the stadium gate (an id in meta.stadium_gates) they enter by. */
export interface GuestKind {
  kind: string;
  label: string;
  group: string;
  gate: number;
  note?: string;
}

/** A guest the graduate has named for one invitation. `kind` is a GuestKind's kind; `gender` is unset until the graduate picks one. */
export interface Guest {
  name: string;
  kind: string;
  gender?: Gender;
}

/** What a graduate's guests need on ceremony day. */
export interface GuestGuide {
  /** Local Riyadh time, like the stations' dates. */
  arrival: string;
  stadium_gates: GuestKind[];
  parking: string;
  bus_dropoff: string;
  carts: string;
  activities: { where: string; items: string[] };
  /** Where guests meet the graduate after the ceremony, by the graduate's gender. */
  meet_after: Record<Gender, string>;
  leaving: string;
}

/** A stadium gate. Guests' gates carry the pin they open in Google Maps. */
export interface StadiumGateMeta {
  id: number;
  name: string;
  lat?: number;
  lon?: number;
}

export interface JourneyMeta {
  university: string;
  batch: number;
  note: string;
  ceremony: { date: string; start: string; venue: string };
  rehearsal: { date: string; start: string; end: string };
  timezone: string;
  stadium_gates?: StadiumGateMeta[];
  stadium_exits?: string[];
}

export interface Graduate {
  graduate_id: string;
  student_id: string;
  name: string;
  gender: Gender;
  college: string;
  college_code: string;
  degree: Degree;
  major: string;
  march_group: string;
  college_order_in_march: number;
  seat_zone: string;
  seat_row: number;
  seat_number: number;
  guest_tickets: number;
  gown_pickup_date: string;
  stadium_gate: string;
  stadium_exit: string;
  gown_pickup_location: string;
}

export interface College {
  code: string;
  name: string;
  /** From KFUPM's identity guideline. */
  color: string;
  /** The colour as it looks on the gowns. */
  satin: string;
  counts: Record<Category, number>;
}

/** Who the journey is for. `graduate` is set only when a specific person was found. */
export interface Profile {
  gender: Gender;
  collegeCode: string;
  degree: Degree;
  graduate: Graduate | null;
}
