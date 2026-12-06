'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, GraduationCap, MapPin, Sparkles } from 'lucide-react';

const stops = [
  ['حالة التخرج', 'تأكد من جاهزيتك للانطلاق'], ['موعد الزي', 'اعرف متى وأين تستلم زيك'], ['استلام الزي', 'تفاصيل الاستلام وموقعه'],
  ['الدعوات', 'جهّز دعوات عائلتك'], ['البروفة', 'موعد ومكان البروفة'], ['المواقف', 'خطط لوصولك بسهولة'],
  ['الحافلات', 'اعرف نقطة ومسار الحافلة'], ['الطريق إلى البوابة', 'اتبع مسارك داخل الاستاد'], ['الجلوس', 'اكتشف مقعد كليتك'],
  ['الشهادة', 'استعد للحظة استلامها'], ['بعد الحفل', 'اعرف ما الخطوة التالية'],
] as const;

export default function Home() {
  const [active, setActive] = useState(0);
  const go = (index: number) => setActive(Math.min(stops.length - 1, Math.max(0, index)));
  return (
    <main className="shell">
      <header className="topbar"><a className="brand" href="#top"><span className="brand-mark"><GraduationCap size={21}/></span> رحلة الخريج</a><span className="edition">دفعة ٥٧ <i/> ديسمبر ٢٠٢٦</span></header>
      <section className="hero" id="top">
        <div className="hero-copy"><div className="eyebrow"><Sparkles size={14}/> يومك الكبير يبدأ من هنا</div><h1>رحلتك إلى<br/><em>لحظة التخرج.</em></h1><p>كل ما تحتاج معرفته، في مكان واحد. تنقّل بين محطاتك واستعد لكل لحظة حتى استلام شهادتك.</p><div className="profile"><div className="avatar">خ</div><div><strong>أهلًا بك، أيها الخريج</strong><span>رحلتك الشخصية إلى حفل التخرج</span></div></div></div>
        <div className="hero-card"><div className="card-top"><span>العد التنازلي لحفل التخرج</span><span className="live-dot"/> قريبًا</div><div className="countdown"><div><b>٠٢</b><small>يوم</small></div><span>:</span><div><b>١٤</b><small>ساعة</small></div><span>:</span><div><b>٣٦</b><small>دقيقة</small></div></div><div className="event-line"><CalendarDays size={17}/><span>حفل التخرج <strong>٨ ديسمبر ٢٠٢٦</strong></span></div><div className="event-line"><MapPin size={17}/><span>الموقع <strong>الاستاد الرئيسي</strong></span></div><div className="card-glow"/></div>
      </section>
      <section className="journey">
        <div className="section-heading"><div><div className="eyebrow">خطوتك القادمة</div><h2>محطات رحلتك</h2></div><div className="progress-label"><strong>{String(active + 1).padStart(2, '0')}</strong><span> / 11 محطة</span></div></div>
        <div className="progress-track"><span style={{width: `${((active + 1) / stops.length) * 100}%`}}/></div>
        <div className="station-layout"><nav className="station-list" aria-label="محطات رحلة الخريج">{stops.map(([title], i) => <button key={title} className={`station ${active === i ? 'selected' : ''} ${i < active ? 'done' : ''}`} onClick={() => go(i)}><span className="station-number">{String(i + 1).padStart(2, '0')}</span><span>{title}</span>{i === active && <span className="station-arrow"><ArrowLeft size={16}/></span>}</button>)}</nav>
          <article className="detail-card"><div className="detail-kicker">المحطة {String(active + 1).padStart(2, '0')} <span>من {stops.length}</span></div><div className="detail-icon"><MapPin size={22}/></div><h3>{stops[active][0]}</h3><p>{stops[active][1]}. ستظهر هنا الإرشادات والمواعيد والمعلومات المخصصة لك عند ربط بيانات الحفل.</p><div className="next-info"><span className="next-icon"><CalendarDays size={17}/></span><div><small>الموعد التالي</small><strong>سيتم الإعلان عنه قريبًا</strong></div></div><div className="controls"><button className="back" onClick={() => go(active - 1)} disabled={active === 0}><ArrowRight size={17}/> السابقة</button><button className="forward" onClick={() => go(active + 1)} disabled={active === stops.length - 1}>المحطة التالية <ArrowLeft size={17}/></button></div></article></div>
        <div className="seat-teaser"><div className="seat-icon"><MapPin size={19}/></div><div><strong>أين سيكون مقعدك؟</strong><span>خريطة الاستاد ومسار موكب الخريجين</span></div><span className="soon">قريبًا</span></div>
      </section>
      <footer>صُنع بكل فخر للحظة لا تتكرر <span>✳</span></footer>
    </main>
  );
}
