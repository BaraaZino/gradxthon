import type { Graduate, Profile } from './types';

/** Loaded on demand: the list is only needed once someone enters an ID. */
export const loadGraduates = async () => (await import('@/data/mock_graduates.json')).default as Graduate[];

const ID_DIGITS = 9;

const toLatinDigits = (text: string) => text.replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));

/**
 * Keeps only what a student ID can hold while it is typed or pasted: an optional "s", then digits.
 * Arabic digits become Latin ones, so s202077581, S202077581, 202077581 and ٢٠٢٠٧٧٥٨١ all work.
 */
export function toStudentIdInput(text: string) {
  const kept = toLatinDigits(text).toLowerCase().replace(/[^s\d]/g, '');
  const digits = kept.replace(/s/g, '');
  return kept.startsWith('s') ? `s${digits}` : digits;
}

/** More digits than any student ID. Refused rather than cut, so a long paste can't turn into someone else's ID. */
export const isTooLongForStudentId = (text: string) => text.replace(/^s/, '').length > ID_DIGITS;

/** A complete student ID, as `toStudentIdInput` gives it: 9 digits, with or without the "s". */
export const isStudentId = (text: string) => new RegExp(`^s?\\d{${ID_DIGITS}}$`).test(text);

/** The graduates with this student ID. One student_id can belong to two people. */
export function findGraduates(graduates: Graduate[], input: string) {
  const digits = toStudentIdInput(input).replace(/^s/, '');
  return graduates.filter((graduate) => graduate.student_id.toLowerCase() === `s${digits}`);
}

/** Who the welcome card's demo buttons enter as, by `graduate_id`, so a visitor can try the journey without knowing an ID. */
export const DEMO_GRADUATES: { label: string; id: string }[] = [
  { label: 'خريج', id: 'G57-0033' },
  { label: 'خريجة', id: 'G57-0001' },
];

export const profileOf = (graduate: Graduate): Profile => ({
  gender: graduate.gender,
  collegeCode: graduate.college_code,
  degree: graduate.degree,
  graduate,
});
