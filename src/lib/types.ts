export type Gender = 'ذكر' | 'أنثى';
export type Degree = 'بكالوريوس' | 'ماجستير' | 'دكتوراه';
/** Men or women (M/F), bachelor's or graduate studies (B/G). */
export type Category = 'MB' | 'MG' | 'FB' | 'FG';

/** What a graduate wears to the ceremony, piece by piece. Each is drawn in the gown room's locker, in src/components/world/scenes/GownRoom.tsx. */
export type Piece = 'bisht' | 'thobe' | 'ghutra' | 'agal' | 'gown' | 'abaya' | 'hijab' | 'cap' | 'stole' | 'shoes';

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
  dress_code?: string;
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
  male: GenderDetails | null;
  female: GenderDetails | null;
  location: string;
  bring: string[];
  rules?: string[];
  note?: string;
  next_deadline: { label: string; at: string } | null;
  links: { label: string; url: string }[];
}

export interface StadiumGateMeta {
  id: number;
  name: string;
}

export interface JourneyMeta {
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
