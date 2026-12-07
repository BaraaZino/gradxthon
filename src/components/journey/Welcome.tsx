import { useState, type FormEvent } from 'react';
import { colleges, meta, shortCollegeName } from '@/lib/data';
import { findGraduates, loadGraduates, profileOf } from '@/lib/graduates';
import type { Degree, Gender, Graduate, Profile } from '@/lib/types';
import styles from './Welcome.module.css';

const GENDERS: { value: Gender; label: string }[] = [
  { value: 'ذكر', label: 'خريج' },
  { value: 'أنثى', label: 'خريجة' },
];
const DEGREES: Degree[] = ['بكالوريوس', 'ماجستير', 'دكتوراه'];

interface Props {
  profile: Profile | null;
  /** Where the journey continues from here, in words. */
  startLabel: string;
  onIdentify: (profile: Profile) => void;
  onStart: () => void;
  onForget: () => void;
}

/** The first screen. It asks once who the journey is for. */
export function Welcome({ profile, startLabel, onIdentify, onStart, onForget }: Props) {
  const [mode, setMode] = useState<'id' | 'college'>('id');
  const [studentId, setStudentId] = useState('');
  const [matches, setMatches] = useState<Graduate[]>([]);
  const [error, setError] = useState<string | null>(null);

  const submitId = async (event: FormEvent) => {
    event.preventDefault();
    const found = findGraduates(await loadGraduates(), studentId);
    setMatches(found.length > 1 ? found : []);
    setError(found.length ? null : `لم نجد هذا الرقم في قائمة الدفعة ${meta.batch}. تأكد منه، أو تابع باختيار كليتك.`);
    if (found.length === 1) onIdentify(profileOf(found[0]));
  };

  const tryDemo = async (gender: Gender) => {
    const demo = (await loadGraduates()).find((graduate) => graduate.gender === gender);
    if (demo) onIdentify(profileOf(demo));
  };

  const submitCollege = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onIdentify({
      gender: form.get('gender') as Gender,
      collegeCode: String(form.get('college')),
      degree: form.get('degree') as Degree,
      graduate: null,
    });
  };

  if (profile) {
    const name = profile.graduate?.name.split(' ')[0];
    return (
      <div className={styles.panel} data-card>
        <h1>{name ? `مبارك يا ${name}` : 'مبارك لك'}</h1>
        <p className={styles.lead}>
          {profile.gender === 'ذكر' ? 'أنت' : 'أنتِ'} في رحلة خريجي الدفعة {meta.batch}.
        </p>
        <button type="button" className={styles.primary} onClick={onStart}>
          {startLabel}
        </button>
        <button type="button" className={styles.link} onClick={onForget}>
          الدخول برقم آخر
        </button>
      </div>
    );
  }

  return (
    <div className={styles.panel} data-card>
      <h1>رحلة الخريج</h1>
      <p className={styles.lead}>كل ما تحتاجه لحفل تخرجك، محطة بعد محطة.</p>

      {mode === 'id' ? (
        <form onSubmit={submitId}>
          <label htmlFor="student-id">رقمك الجامعي</label>
          <div className={styles.row}>
            <input
              id="student-id"
              name="student-id"
              dir="ltr"
              autoComplete="off"
              placeholder="s202077581"
              required
              value={studentId}
              aria-describedby={error ? 'student-id-error' : undefined}
              onChange={(event) => setStudentId(event.target.value)}
            />
            <button type="submit" className={styles.primary}>
              ابدأ
            </button>
          </div>
          {error && (
            <p id="student-id-error" className={styles.error} role="alert">
              {error}
            </p>
          )}
          {matches.length > 0 && (
            <div className={styles.choices} role="alert">
              <p>هذا الرقم لأكثر من خريج. من أنت؟</p>
              {matches.map((graduate) => (
                <button key={graduate.graduate_id} type="button" onClick={() => onIdentify(profileOf(graduate))}>
                  {graduate.name}، {shortCollegeName(graduate.college)}
                </button>
              ))}
            </div>
          )}
          <div className={styles.choices}>
            <p>أو جرّب ببيانات تجريبية</p>
            {GENDERS.map(({ value, label }) => (
              <button key={value} type="button" onClick={() => tryDemo(value)}>
                {label}
              </button>
            ))}
          </div>
        </form>
      ) : (
        <form onSubmit={submitCollege} className={styles.college}>
          <fieldset>
            <legend>أنا</legend>
            {GENDERS.map(({ value, label }) => (
              <label key={value}>
                <input type="radio" name="gender" value={value} required />
                {label}
              </label>
            ))}
          </fieldset>
          <label htmlFor="college">الكلية</label>
          <select id="college" name="college">
            {colleges.map((college) => (
              <option key={college.code} value={college.code}>
                {shortCollegeName(college.name)}
              </option>
            ))}
          </select>
          <label htmlFor="degree">الدرجة العلمية</label>
          <select id="degree" name="degree">
            {DEGREES.map((degree) => (
              <option key={degree}>{degree}</option>
            ))}
          </select>
          <button type="submit" className={styles.primary}>
            ابدأ
          </button>
        </form>
      )}
      <button type="button" className={styles.link} onClick={() => setMode(mode === 'id' ? 'college' : 'id')}>
        {mode === 'id' ? 'المتابعة باختيار الكلية' : 'الدخول بالرقم الجامعي'}
      </button>
    </div>
  );
}
