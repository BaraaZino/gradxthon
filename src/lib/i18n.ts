// Interface text in Arabic (the primary language) and English, plus the language switch.
// Data text (stations, colleges, names) comes from the JSON files through lib/ceremony.ts.
import { useEffect, useSyncExternalStore } from 'react';
import type { Lang } from './ceremony';

const ar = {
  appName: 'رحلة الخريج',
  classOf: 'الدفعة',
  switchTo: 'English',
  switchLabel: 'Switch to English',
  loading: 'جارٍ تجهيز الاستاد…',
  views: { '3d': 'مجسّم', map: 'خريطة', follow: 'تتبّع', flat: 'مبسّط' },
  viewsLabel: 'طريقة العرض',
  hint: 'اسحب للتدوير · مرّر للتكبير',
  station: (n: string, title: string) => `المحطة ${n} · ${title}`,
  pickLabel: 'جرّب الرحلة باسم خريج',
  sample: '(بيانات تجريبية)',
  facts: { zone: 'المنطقة', seat: 'الصف · المقعد', entry: 'الدخول', exit: 'الخروج' },
  ordinals: ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة'],
  stepEnter: (gate: string) => `ادخل من ${gate}`,
  stepMarch: 'المسيرة حول منطقة الجلوس',
  stepMarchHint: (ord: string, group: string) => `كليتك ${ord} في مجموعة ${group}. تسير عكس عقارب الساعة مرورًا ببوابة المسيرة.`,
  stepStage: 'استلام الشهادة على المنصة',
  stepSeat: (row: string, seat: string) => `مقعدك: صف ${row} · مقعد ${seat}`,
  stepSeatHint: (group: string, zone: string) => `${group} · منطقة ${zone}`,
  stepExit: (exit: string) => `اخرج من ${exit}`,
  play: { pause: 'إيقاف مؤقت', again: 'أعد المشاهدة', toExit: 'تابع إلى المخرج', resume: 'تابع', start: 'شاهد رحلتك في الحفل', next: 'الخطوة التالية', restart: 'من البداية' },
  lineup: (group: string) => `ترتيب ${group} في المسيرة`,
  lineupLabel: 'ترتيب المسيرة',
  graduatesCount: (n: string) => `${n} خريج`,
  ahead: 'أمام كليتك:',
  leads: 'كليتك في مقدمة المجموعة',
  behind: 'خلفها:',
  last: 'وهي آخر المجموعة',
  collapse: 'تصغير اللوحة',
  expand: 'توسيع اللوحة',
  noWebgl: 'هذا الجهاز لا يعرض المجسّم ثلاثي الأبعاد، فهذه خريطة مبسطة لمسارك.',
  heavy: 'العرض ثلاثي الأبعاد بطيء على هذا الجهاز، فانتقلنا إلى الخريطة المبسطة.',
  try3d: 'جرّب ثلاثي الأبعاد',
  mapLabel: 'خريطة الاستاد المبسطة ومسارك فيها',
  // in the scene
  you: 'أنت',
  marchStart: 'بداية المسيرة',
  stagePin: 'المنصة · شهادتك',
  seatPin: (zone: string) => `مقعدك · ${zone}`,
  marchGate: 'بوابة المسيرة',
  led: { title: (n: string) => `حفل تخرج الدفعة ${n}`, cheer: 'مبروك يا خريج', side: (n: string) => `الدفعة ${n}`, short: 'مبروك' },
  // home
  home: {
    eyebrow: (n: string) => `حفل تخرج الدفعة ${n}`,
    title: 'كل ما تحتاجه ليوم تخرجك،',
    titleEm: 'خطوة بخطوة.',
    lead: (n: string) => `من تأكيد الحضور واستلام الروب إلى مقعدك في الاستاد واستلام شهادتك: ${n} محطة، لكل منها موعدها ومكانها.`,
    cta: 'اعرف مقعدك في الاستاد',
    browse: 'تصفّح المحطات',
    countdown: 'العد التنازلي لحفل التخرج',
    soon: 'قريبًا',
    started: 'بدأ الحفل',
    units: ['يوم', 'ساعة', 'دقيقة'],
    ceremony: 'حفل التخرج',
    venue: 'الموقع',
    next: 'خطوتك القادمة',
    stations: 'محطات رحلتك',
    of: (n: string) => `من ${n}`,
    stationsCount: (n: string) => `/ ${n} محطة`,
    stationsLabel: 'محطات رحلة الخريج',
    deadline: 'الموعد التالي',
    location: 'المكان',
    prev: 'السابقة',
    nextStation: 'المحطة التالية',
    onMap: 'شاهدها على خريطة الاستاد',
  },
};

export type Strings = typeof ar;

const en: Strings = {
  appName: 'Graduate Journey',
  classOf: 'Class',
  switchTo: 'العربية',
  switchLabel: 'التبديل إلى العربية',
  loading: 'Setting up the stadium…',
  views: { '3d': '3D', map: 'Map', follow: 'Follow', flat: '2D' },
  viewsLabel: 'View',
  hint: 'Drag to orbit · scroll to zoom',
  station: (n, title) => `Station ${n} · ${title}`,
  pickLabel: 'Try the journey as a graduate',
  sample: '(sample data)',
  facts: { zone: 'Zone', seat: 'Row · Seat', entry: 'Entry', exit: 'Exit' },
  ordinals: ['1st', '2nd', '3rd', '4th', '5th', '6th'],
  stepEnter: (gate) => `Enter through the ${gate}`,
  stepMarch: 'Procession around the seating',
  stepMarchHint: (ord, group) => `Your college walks ${ord} in the ${group} group, anticlockwise through the procession gate.`,
  stepStage: 'Receive your certificate on stage',
  stepSeat: (row, seat) => `Your seat: row ${row} · seat ${seat}`,
  stepSeatHint: (group, zone) => `${group} · zone ${zone}`,
  stepExit: (exit) => `Leave by the ${exit}`,
  play: { pause: 'Pause', again: 'Watch again', toExit: 'Continue to the exit', resume: 'Resume', start: 'Watch your ceremony journey', next: 'Next step', restart: 'From the start' },
  lineup: (group) => `${group}: procession order`,
  lineupLabel: 'Procession order',
  graduatesCount: (n) => `${n} graduates`,
  ahead: 'Ahead of your college:',
  leads: 'Your college leads the group',
  behind: 'Behind it:',
  last: 'it is last in the group',
  collapse: 'Collapse panel',
  expand: 'Expand panel',
  noWebgl: "This device can't show the 3D stadium, so here is a simple map of your route.",
  heavy: '3D runs slowly on this device, so we switched to the simple map.',
  try3d: 'Try 3D',
  mapLabel: 'Simple stadium map with your route',
  you: 'You',
  marchStart: 'Procession start',
  stagePin: 'Stage · your certificate',
  seatPin: (zone) => `Your seat · ${zone}`,
  marchGate: 'Procession gate',
  led: { title: (n) => `Class of ${n} Graduation`, cheer: 'Congratulations!', side: (n) => `Class of ${n}`, short: 'Congrats' },
  home: {
    eyebrow: (n) => `Class ${n} graduation ceremony`,
    title: 'Everything for your graduation day,',
    titleEm: 'step by step.',
    lead: (n) => `From confirming attendance and collecting your gown to finding your seat and receiving your certificate: ${n} stations, each with its date and place.`,
    cta: 'Find your seat in the stadium',
    browse: 'Browse the stations',
    countdown: 'Countdown to the ceremony',
    soon: 'Soon',
    started: 'The ceremony has started',
    units: ['days', 'hours', 'minutes'],
    ceremony: 'Ceremony',
    venue: 'Venue',
    next: 'Your next step',
    stations: 'Your stations',
    of: (n) => `of ${n}`,
    stationsCount: (n) => `/ ${n} stations`,
    stationsLabel: 'Graduate journey stations',
    deadline: 'Next deadline',
    location: 'Place',
    prev: 'Previous',
    nextStation: 'Next station',
    onMap: 'See it on the stadium map',
  },
};

export const strings = (lang: Lang) => (lang === 'en' ? en : ar);

/* ---------- the language switch: ?lang=en or the saved choice, Arabic otherwise ---------- */

const KEY = 'graduate-journey-lang';
const subs = new Set<() => void>();
const read = (): Lang => {
  const asked = new URLSearchParams(location.search).get('lang');
  return (asked ?? localStorage.getItem(KEY)) === 'en' ? 'en' : 'ar';
};
const subscribe = (fn: () => void) => {
  subs.add(fn);
  addEventListener('storage', fn);
  return () => { subs.delete(fn); removeEventListener('storage', fn); };
};

export function setLang(lang: Lang) {
  localStorage.setItem(KEY, lang);
  const url = new URL(location.href);
  if (url.searchParams.has('lang')) { url.searchParams.delete('lang'); history.replaceState(null, '', url); }
  subs.forEach((fn) => fn());
}

/** the current language; keeps <html lang dir> in step so the page flips between RTL and LTR */
export function useLang() {
  const lang = useSyncExternalStore(subscribe, read, () => 'ar' as Lang);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  return { lang, t: strings(lang) };
}
