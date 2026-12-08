import { useEffect, useRef } from 'react';
import { collegeByCode, shortCollegeName, sourceLabel } from '@/lib/data';
import type { Piece, Profile, WardrobePiece } from '@/lib/types';
import styles from './LockerPieces.module.css';

interface Props {
  profile: Profile;
  pieces: WardrobePiece[];
  /** The piece the camera is close to in the gown room, if any. */
  focus: Piece | null;
  onFocus: (piece: Piece | null) => void;
  reducedMotion: boolean;
}

/**
 * Station 3's card, under the station's own answer: what is in your locker, each piece with who provides it and one line
 * about it. Choosing one takes the camera up to it in the gown room; choosing it again steps back.
 */
export function LockerPieces({ profile, pieces, focus, onFocus, reducedMotion }: Props) {
  const female = profile.gender === 'أنثى';
  const college = collegeByCode(profile.collegeCode);
  const list = useRef<HTMLUListElement>(null);

  // A piece chosen in the scene scrolls into view in the card as well, without moving anything else on the page.
  useEffect(() => {
    const item = focus && list.current?.querySelector<HTMLElement>(`[data-piece="${focus}"]`);
    const card = item && item.closest<HTMLElement>('[data-card]');
    if (!item || !card) return;
    const [inner, outer] = [item.getBoundingClientRect(), card.getBoundingClientRect()];
    const by = inner.top < outer.top ? inner.top - outer.top - 8 : inner.bottom > outer.bottom ? inner.bottom - outer.bottom + 8 : 0;
    if (by) card.scrollBy({ top: by, behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [focus, reducedMotion]);

  return (
    <section className={styles.locker} aria-labelledby="locker-title">
      <h3 id="locker-title" className={styles.title}>
        في خزانتك
      </h3>
      <p className={styles.hint}>{female ? 'اضغطي على أي قطعة لتقتربي منها.' : 'اضغط على أي قطعة لتقترب منها.'}</p>
      <ul ref={list} className={styles.pieces}>
        {pieces.map(({ id, name, source, note }) => (
          <li key={id}>
            <button type="button" className={styles.piece} data-piece={id} aria-pressed={focus === id} onClick={() => onFocus(focus === id ? null : id)}>
              <span className={styles.text}>
                <strong>
                  {name}
                  {id === 'stole' && college && (
                    <span className={styles.college}>
                      <span className={styles.swatch} style={{ background: college.color }} aria-hidden />
                      {shortCollegeName(college.name)}
                    </span>
                  )}
                </strong>
                <small>{note}</small>
              </span>
              <span className={styles.source} data-own={source === 'own' || undefined}>
                {sourceLabel(source, profile.gender)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
