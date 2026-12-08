import { Accessibility, ChevronRight, Download, House, Info, Lock, Plus, Share2, X } from 'lucide-react';
import { useEffect, useId, useState, type RefObject } from 'react';
import { CARD_SIZE, canShareImages, drawGuestCard, saveImage, shareImage } from '@/lib/guestCard';
import { bonusOf, gateName, guestCardContent, guestGuide, guestKinds, guestLabel, isNamed, kindOf, useGuests } from '@/lib/guests';
import type { Guest, Profile, Station } from '@/lib/types';
import styles from './GuestsDialog.module.css';

type Update = ReturnType<typeof useGuests>['update'];

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className={styles.iconButton} aria-label="إغلاق" onClick={onClose}>
      <X size={22} aria-hidden />
    </button>
  );
}

function GuestRow({ guest, index, update, onCard }: { guest: Guest; index: number; update: Update; onCard: () => void }) {
  const id = useId();
  const kind = kindOf(guest);
  const named = isNamed(guest);
  const label = guestLabel(guest, index);
  return (
    <li className={styles.guest} data-empty={!named || undefined}>
      <div className={styles.top}>
        <span className={styles.avatar} aria-hidden>
          {named ? [...guest.name.trim()][0] : <Plus size={16} />}
        </span>
        <input
          className={styles.name}
          value={guest.name}
          onChange={(event) => update(index, { name: event.target.value })}
          placeholder={`اسم الضيف ${index + 1}`}
          aria-label={`اسم الضيف ${index + 1}`}
          maxLength={40}
          autoComplete="off"
          enterKeyHint="done"
        />
        <button type="button" className={styles.share} aria-label={`بطاقة ${label}`} disabled={!named} onClick={onCard}>
          <Share2 size={18} aria-hidden />
        </button>
      </div>
      <fieldset className={styles.kinds}>
        <legend>كيف يأتي {label}؟</legend>
        {guestKinds.map((option) => (
          <label key={option.kind}>
            <input
              type="radio"
              name={id}
              value={option.kind}
              checked={kind?.kind === option.kind}
              onChange={() => update(index, { kind: option.kind })}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </fieldset>
      {kind && (
        <p className={styles.gate}>
          <House size={16} aria-hidden />
          الدخول من {gateName(kind)}
        </p>
      )}
      {kind?.note && <p className={styles.kindNote}>{kind.note}</p>}
    </li>
  );
}

interface ListProps {
  station: Station;
  guests: Guest[];
  update: Update;
  onCard: (index: number) => void;
  onClose: () => void;
}

/** "My guests": a name and a kind for each invitation, which decides the guest's gate. */
function GuestList({ station, guests, update, onCard, onClose }: ListProps) {
  const bonus = bonusOf(station);
  const named = guests.filter(isNamed).length;
  const first = guests.findIndex(isNamed);
  return (
    <div className={styles.content}>
      <header className={styles.head}>
        <h2 id="guests-title">ضيوفي</h2>
        <span>
          سمّيت {named} من {guests.length}
        </span>
        <CloseButton onClose={onClose} />
      </header>
      <ol className={styles.guests}>
        {guests.map((guest, i) => (
          <GuestRow key={i} guest={guest} index={i} update={update} onCard={() => onCard(i)} />
        ))}
        {bonus && (
          <li className={styles.locked}>
            <span className={styles.avatar} aria-hidden>
              <Lock size={16} />
            </span>
            <p>
              {bonus.count === 1 ? 'دعوة إضافية' : `${bonus.count} دعوات إضافية`}
              <small>
                تُفتح بعد حضورك {bonus.title}، {bonus.day}
              </small>
            </p>
          </li>
        )}
      </ol>
      {guestGuide && (
        <p className={styles.note}>
          <Accessibility size={16} aria-hidden />
          {guestGuide.carts}
        </p>
      )}
      <p className={styles.note}>
        <Lock size={16} aria-hidden />
        الأسماء تبقى على جهازك فقط، ولا تُرسل إلى أي جهة.
      </p>
      <button type="button" className={styles.primary} disabled={first === -1} onClick={() => onCard(first)}>
        {first === -1 ? 'سمِّ ضيفًا لتصنع بطاقته' : 'أرسل بطاقة لكل ضيف'}
      </button>
    </div>
  );
}

interface CardProps {
  station: Station;
  profile: Profile;
  guests: Guest[];
  index: number;
  onShow: (index: number | null) => void;
  onClose: () => void;
}

/** One guest's card as an image, made in the browser, to share from the phone's share sheet or save. */
function GuestCardView({ station, profile, guests, index, onShow, onClose }: CardProps) {
  const guest = guests[index];
  const label = guestLabel(guest, index);
  const [image, setImage] = useState<{ blob: Blob; url: string; fileName: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState('');
  const [shareable] = useState(canShareImages);
  const next = guests.findIndex((other, i) => i > index && isNamed(other));
  const { name, kind } = guest;

  useEffect(() => {
    const content = guestCardContent(profile, { name, kind }, index, station);
    if (!content) return;
    let url = '';
    let cancelled = false;
    drawGuestCard(content)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setImage({ blob, url, fileName: content.fileName });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [profile, name, kind, index, station]);

  const share = async () => {
    if (!image) return;
    const result = await shareImage(image.blob, image.fileName, `بطاقة ${label}`);
    setStatus(result === 'saved' ? 'حُفظت الصورة في جهازك.' : '');
  };
  const save = () => {
    if (!image) return;
    saveImage(image.blob, image.fileName);
    setStatus('حُفظت الصورة في جهازك.');
  };

  return (
    <div className={styles.content}>
      <header className={styles.head}>
        <button type="button" className={styles.iconButton} aria-label="العودة إلى ضيوفي" onClick={() => onShow(null)}>
          <ChevronRight size={22} aria-hidden />
        </button>
        <h2 id="guests-title">بطاقة {label}</h2>
        <span>
          صورة <bdi>{CARD_SIZE.width}×{CARD_SIZE.height}</bdi>
        </span>
        <CloseButton onClose={onClose} />
      </header>
      <div className={styles.preview}>
        {image ? (
          // A blob URL made in the browser, which next/image can't optimise.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image.url} alt={`بطاقة ${label} لحفل التخرج`} width={CARD_SIZE.width} height={CARD_SIZE.height} />
        ) : (
          <p role="status">{failed ? 'تعذّر تجهيز البطاقة في هذا المتصفح.' : 'نجهّز البطاقة…'}</p>
        )}
      </div>
      <div className={styles.actions}>
        {shareable && (
          <button type="button" className={styles.primary} disabled={!image} onClick={share}>
            <Share2 size={18} aria-hidden />
            مشاركة
          </button>
        )}
        <button type="button" className={shareable ? styles.secondary : styles.primary} disabled={!image} onClick={save}>
          <Download size={18} aria-hidden />
          حفظ الصورة
        </button>
      </div>
      <p className={styles.status} role="status">
        {status}
      </p>
      <p className={styles.info}>
        <Info size={20} aria-hidden />
        <span>
          <b>البطاقة للتعريف فقط.</b> الدخول بالدعوة الرسمية ذات الباركود، {profile.gender === 'أنثى' ? 'فأرسلي' : 'فأرسل'} الدعوة
          الرسمية إلى {label} أيضًا.
        </span>
      </p>
      <button type="button" className={styles.ghost} onClick={() => onShow(next === -1 ? null : next)}>
        {next === -1 ? 'العودة إلى ضيوفي' : `التالي: بطاقة ${guestLabel(guests[next], next)}`}
      </button>
    </div>
  );
}

interface Props {
  dialogRef: RefObject<HTMLDialogElement | null>;
  station: Station;
  profile: Profile;
}

/** The guests sheet: naming a guest for each invitation, then a card for each of them. */
export function GuestsDialog({ dialogRef, station, profile }: Props) {
  const { guests, update } = useGuests(profile.graduate);
  const [cardFor, setCardFor] = useState<number | null>(null);
  const close = () => dialogRef.current?.close();
  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="guests-title"
      onClose={() => setCardFor(null)}
      onClick={(event) => event.target === event.currentTarget && close()}
    >
      {cardFor === null || !guests[cardFor] ? (
        <GuestList station={station} guests={guests} update={update} onCard={setCardFor} onClose={close} />
      ) : (
        <GuestCardView key={cardFor} station={station} profile={profile} guests={guests} index={cardFor} onShow={setCardFor} onClose={close} />
      )}
    </dialog>
  );
}
