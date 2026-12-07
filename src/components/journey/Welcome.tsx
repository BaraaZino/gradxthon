import { useState, type FormEvent } from 'react';
import { meta, shortCollegeName } from '@/lib/data';
import { findGraduates, isStudentId, isTooLongForStudentId, loadGraduates, profileOf, toStudentIdInput } from '@/lib/graduates';
import type { Graduate, Profile } from '@/lib/types';
import styles from './Welcome.module.css';

const FORMAT_ERROR = 'الرقم الجامعي 9 أرقام، مثل s202077581.';

interface Props {
  profile: Profile | null;
  onIdentify: (profile: Profile) => void;
}

/** The first screen, and the only way in: the stations open once a student ID is found in the batch list. */
export function Welcome({ profile, onIdentify }: Props) {
  const [studentId, setStudentId] = useState('');
  const [matches, setMatches] = useState<Graduate[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setMatches([]);
    if (!isStudentId(studentId)) {
      setError(FORMAT_ERROR);
      return;
    }
    setChecking(true);
    try {
      const found = findGraduates(await loadGraduates(), studentId);
      setError(found.length ? null : `لم نجد هذا الرقم في قائمة الدفعة ${meta.batch}.`);
      if (found.length > 1) setMatches(found);
      if (found.length === 1) onIdentify(profileOf(found[0]));
    } catch {
      setError('تعذّر التحقق من الرقم الآن. تأكد من اتصالك وأعد المحاولة.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className={styles.panel} data-card>
      <h1>رحلة الخريج</h1>
      <p className={styles.lead}>كل ما تحتاجه لحفل تخرجك، محطة بعد محطة.</p>

      <form onSubmit={submit} noValidate>
        <label htmlFor="student-id">رقمك الجامعي</label>
        <div className={styles.row}>
          <input
            id="student-id"
            name="student-id"
            dir="ltr"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="s202077581"
            value={studentId}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'student-id-error' : 'student-id-hint'}
            onChange={(event) => {
              const next = toStudentIdInput(event.target.value);
              setMatches([]);
              if (isTooLongForStudentId(next)) {
                setError(FORMAT_ERROR);
                return;
              }
              setStudentId(next);
              setError(null);
            }}
          />
          <button type="submit" className={styles.primary} disabled={checking}>
            {checking ? 'لحظة…' : 'ابدأ'}
          </button>
        </div>
        {error ? (
          <p id="student-id-error" className={styles.error} role="alert">
            {error}
          </p>
        ) : (
          <p id="student-id-hint" className={styles.hint}>
            {profile?.graduate ? `دخلت باسم ${profile.graduate.name}. أدخل رقمًا آخر للتبديل.` : 'تُفتح محطات رحلتك بعد التحقق من رقمك.'}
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
      </form>
    </div>
  );
}
