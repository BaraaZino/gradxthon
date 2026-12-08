import { ArrowRight, ChevronLeft, ChevronRight, Download, House, Lock, Plus, Share2 } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode, type RefObject } from 'react';
import { WhatsAppLogo } from '@/components/WhatsAppLogo';
import { CARD_SIZE, drawGuestCard, saveImage } from '@/lib/guestCard';
import {
  bonusOf,
  gateName,
  guestCardContent,
  guestGuide,
  guestKinds,
  guestLabel,
  guestMessage,
  isNamed,
  kindOf,
  useGuests,
  whatsAppLink,
} from '@/lib/guests';
import type { Gender, Guest, Profile, Station } from '@/lib/types';
import styles from './GuestsPanel.module.css';

type Update = ReturnType<typeof useGuests>['update'];

/** How the graduate says whether a guest is a man or a woman, which dresses their figure in the scene. */
const GENDERS: [Gender, string][] = [
  ['ذكر', 'رجل'],
  ['أنثى', 'امرأة'],
];

interface HeadProps {
  title: string;
  back: string;
  onBack: () => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
  children?: ReactNode;
}

/** The top of a view inside the invitations card: back to the view before, and the view's name. */
function PanelHead({ title, back, onBack, headingRef, children }: HeadProps) {
  return (
    <header className={styles.head}>
      <button type="button" className={styles.iconButton} aria-label={back} onClick={onBack}>
        <ArrowRight size={20} aria-hidden />
      </button>
      <h2 ref={headingRef} tabIndex={-1}>
        {title}
      </h2>
      {children}
    </header>
  );
}

function GuestForm({ guest, index, update, onCard }: { guest: Guest; index: number; update: Update; onCard: () => void }) {
  const id = useId();
  const kind = kindOf(guest);
  const named = isNamed(guest);
  const label = guestLabel(guest, index);
  const note = kind?.note ?? guestGuide?.carts;
  return (
    <div className={styles.guest}>
      <div className={styles.nameRow} data-empty={!named || undefined}>
        <label className={styles.nameField}>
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
        </label>
        <fieldset className={`${styles.kinds} ${styles.genders}`}>
          <legend>{label}: رجل أم امرأة؟</legend>
          {GENDERS.map(([value, text]) => (
            <label key={value}>
              <input
                type="radio"
                name={`${id}-gender`}
                value={value}
                checked={guest.gender === value}
                onChange={() => update(index, { gender: value })}
              />
              <span>{text}</span>
            </label>
          ))}
        </fieldset>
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
      {note && <p className={styles.note}>{note}</p>}
      <button type="button" className={styles.primary} disabled={!named} onClick={onCard}>
        <Share2 size={18} aria-hidden />
        {named ? `بطاقة ${label}` : 'سمِّ ضيفك لتصنع بطاقته'}
      </button>
    </div>
  );
}

interface PagerProps {
  station: Station;
  profile: Profile;
  index: number;
  onIndex: (index: number) => void;
  onCard: (index: number) => void;
  onBack: () => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
}

/** "ضيوفي": one invitation at a time, each with a guest's name and the kind of guest, which decides their gate. */
export function GuestPager({ station, profile, index, onIndex, onCard, onBack, headingRef }: PagerProps) {
  const { guests, update } = useGuests(profile.graduate);
  const bonus = bonusOf(station);
  // After the graduate's own invitations, the one the rehearsal adds, still locked.
  const pages = guests.length + (bonus ? 1 : 0);
  const guest = guests[index];
  return (
    <>
      <PanelHead title="ضيوفي" back="العودة إلى الدعوات" onBack={onBack} headingRef={headingRef}>
        <nav className={styles.pages} aria-label="الدعوات">
          <button type="button" aria-label="الدعوة السابقة" disabled={index === 0} onClick={() => onIndex(index - 1)}>
            <ChevronRight size={20} aria-hidden />
          </button>
          <span aria-live="polite">{guest ? `الدعوة ${index + 1} من ${guests.length}` : 'دعوة إضافية'}</span>
          <button type="button" aria-label="الدعوة التالية" disabled={index >= pages - 1} onClick={() => onIndex(index + 1)}>
            <ChevronLeft size={20} aria-hidden />
          </button>
        </nav>
      </PanelHead>
      {guest ? (
        <GuestForm key={index} guest={guest} index={index} update={update} onCard={() => onCard(index)} />
      ) : (
        bonus && (
          <div className={styles.locked}>
            <span className={styles.avatar} aria-hidden>
              <Lock size={16} />
            </span>
            <p>
              {bonus.count === 1 ? 'دعوة إضافية' : `${bonus.count} دعوات إضافية`}
              <small>
                تُفتح بعد حضورك {bonus.title}، {bonus.day}
              </small>
            </p>
          </div>
        )
      )}
      <p className={styles.privacy}>
        <Lock size={14} aria-hidden />
        الأسماء تبقى على جهازك فقط، ولا تُرسل إلى أي جهة.
      </p>
    </>
  );
}

interface PreviewProps {
  station: Station;
  profile: Profile;
  index: number;
  onCard: (index: number) => void;
  onBack: () => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
}

/**
 * One guest's card as an image, made in the browser. WhatsApp opens with the message written, the gate's pin in it, and the
 * graduate picks the guest's chat there; the card is saved at the same moment, to attach in that chat.
 */
export function GuestCardPreview({ station, profile, index, onCard, onBack, headingRef }: PreviewProps) {
  const { guests } = useGuests(profile.graduate);
  const guest = guests[index];
  const label = guest ? guestLabel(guest, index) : '';
  const [image, setImage] = useState<{ blob: Blob; url: string; fileName: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState('');
  const next = guests.findIndex((other, i) => i > index && isNamed(other));
  const name = guest?.name ?? '';
  const kind = guest?.kind ?? '';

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

  const message = guest ? guestMessage(profile, guest, index, station) : null;
  const sendOnWhatsApp = () => {
    if (!image) return;
    saveImage(image.blob, image.fileName);
    setStatus(`حُفظت البطاقة في جهازك، ${profile.gender === 'أنثى' ? 'فأرفقيها' : 'فأرفقها'} في محادثة ${label}.`);
  };
  const save = () => {
    if (!image) return;
    saveImage(image.blob, image.fileName);
    setStatus('حُفظت الصورة في جهازك.');
  };

  return (
    <>
      <PanelHead title={`بطاقة ${label}`} back="العودة إلى ضيوفي" onBack={onBack} headingRef={headingRef} />
      <div className={styles.share}>
        <div className={styles.preview} aria-busy={!image && !failed}>
          {failed ? (
            <p role="status">تعذّر تجهيز البطاقة في هذا المتصفح.</p>
          ) : (
            // A blurred sketch of the card holds its place while the browser draws it.
            <span className={styles.sketch} aria-hidden>
              <i />
              <i />
              <i />
              <i />
            </span>
          )}
          {image && (
            // A blob URL made in the browser, which next/image can't optimise.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image.url} alt={`بطاقة ${label} لحفل التخرج`} width={CARD_SIZE.width} height={CARD_SIZE.height} />
          )}
        </div>
        <div className={styles.actions}>
          {message && (
            <a className={styles.primary} href={whatsAppLink(message)} target="_blank" rel="noreferrer" onClick={sendOnWhatsApp}>
              <WhatsAppLogo size={18} />
              أرسل بواتساب
            </a>
          )}
          <button type="button" className={message ? styles.secondary : styles.primary} disabled={!image} onClick={save}>
            <Download size={18} aria-hidden />
            حفظ الصورة
          </button>
          {next !== -1 && (
            <button type="button" className={styles.ghost} onClick={() => onCard(next)}>
              التالي: {guestLabel(guests[next], next)}
            </button>
          )}
          <p className={styles.status} role="status">
            {status}
          </p>
        </div>
      </div>
      <p className={styles.info}>
        <b>للتعريف فقط.</b> الدخول بالدعوة الرسمية ذات الباركود، {profile.gender === 'أنثى' ? 'فأرسليها' : 'فأرسلها'} إلى {label} أيضًا.
      </p>
    </>
  );
}
