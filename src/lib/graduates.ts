import type { Graduate, Profile } from './types';

/** Loaded on demand: the list is only needed once someone enters an ID. */
export const loadGraduates = async () => (await import('@/data/mock_graduates.json')).default as Graduate[];

const toLatinDigits = (text: string) => text.replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));

/** Accepts s202077581, 202077581, Arabic digits, or a graduate_id. One student_id can match two people. */
export function findGraduates(graduates: Graduate[], input: string) {
  const id = toLatinDigits(input).trim().toLowerCase();
  return graduates.filter((graduate) => {
    const studentId = graduate.student_id.toLowerCase();
    return studentId === id || studentId === `s${id}` || graduate.graduate_id.toLowerCase() === id;
  });
}

export const profileOf = (graduate: Graduate): Profile => ({
  gender: graduate.gender,
  collegeCode: graduate.college_code,
  degree: graduate.degree,
  graduate,
});
