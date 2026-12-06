'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, GraduationCap, MapPin } from 'lucide-react';
import { digits, englishNote, englishVenue, meta, num, stationText, stations, type Lang } from '@/lib/ceremony';
import { setLang, useLang } from '@/lib/i18n';

// stations.json gives local times in meta.timezone (Asia/Riyadh, UTC+3 all year: no daylight saving)
const at = (local: string) => new Date(`${local}:00+03:00`);
const CEREMONY = at(`${meta.ceremony.date}T${meta.ceremony.start}`);
const fmt = (d: Date, lang: Lang, o: Intl.DateTimeFormatOptions) => d.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: meta.timezone, ...o });
const pad = (n: number, lang: Lang) => digits(String(n).padStart(2, '0'), lang);
const ON_MAP = new Set(['gate', 'seating', 'certificate', 'after']); // stations the stadium page shows

// the clock ticks every 30 s; the server render shows no countdown, so hydration never disagrees
const subscribe = (fn: () => void) => { const id = setInterval(fn, 30_000); return () => clearInterval(id); };
const minute = () => Math.floor(Date.now() / 30_000) * 30_000;
const ICON = { size: 18, strokeWidth: 1.75 };

export default function Home() {
  const { lang, t } = useLang();
  const h = t.home;
  const now = useSyncExternalStore(subscribe, minute, () => null);
  const [active, setActive] = useState(0);
  const go = (i: number) => setActive(Math.min(stations.length - 1, Math.max(0, i)));
  const [Back, Forward] = lang === 'ar' ? [ArrowRight, ArrowLeft] : [ArrowLeft, ArrowRight];

  const station = stations[active];
  const text = stationText(station.id, lang);
  const left = now === null ? null : Math.max(0, CEREMONY.getTime() - now);
  const parts = left === null ? null : [Math.floor(left / 864e5), Math.floor(left / 36e5) % 24, Math.floor(left / 6e4) % 60];
  const deadline = station.next_deadline;
  const total = num(stations.length, lang);
  // consecutive stations that share a phase form one group in the list
  const phases = stations.reduce<{ title: string; items: number[] }[]>((acc, st, i) => {
    const title = stationText(st.id, lang).phase;
    if (acc.at(-1)?.title === title) acc.at(-1)!.items.push(i);
    else acc.push({ title, items: [i] });
    return acc;
  }, []);

  return (
    <>
      <div className="shell">
        <header className="topbar">
          <a className="brand" href="#top">
            <span className="brand-mark"><GraduationCap size={18} strokeWidth={1.75} /></span>
            {t.appName}
            <small>{t.classOf} {num(meta.batch, lang)} · {fmt(CEREMONY, lang, { month: 'long', year: 'numeric' })}</small>
          </a>
          <button className="lang-switch" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} lang={lang === 'ar' ? 'en' : 'ar'} aria-label={t.switchLabel}>{t.switchTo}</button>
        </header>

        <main>
          <section className="hero" id="top">
            <div>
              <p className="eyebrow">{h.eyebrow(num(meta.batch, lang))}</p>
              <h1>{h.title} <span>{h.titleEm}</span></h1>
              <p className="lead">{h.lead(total)}</p>
              <div className="actions">
                <Link className="cta" href="/stadium">{h.cta} <Forward {...ICON} /></Link>
                <a className="text-link" href="#stations">{h.browse}</a>
              </div>
            </div>

            <aside className="countdown-card" aria-label={h.countdown}>
              <div className="card-top"><span>{h.countdown}</span><b>{left === 0 ? h.started : h.soon}</b></div>
              <div className="countdown">
                {h.units.map((u, i) => (
                  <div key={u}><b>{parts ? pad(parts[i], lang) : '--'}</b><small>{u}</small></div>
                ))}
              </div>
              <div className="event-line"><span>{h.ceremony}</span><strong>{fmt(CEREMONY, lang, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}</strong></div>
              <div className="event-line"><span>{h.venue}</span><strong>{lang === 'ar' ? meta.ceremony.venue : englishVenue}</strong></div>
              <div className="brand-line" />
            </aside>
          </section>

          <section className="journey" id="stations">
            <div className="section-heading">
              <div><p className="eyebrow">{h.next}</p><h2>{h.stations}</h2></div>
              <div className="progress-label"><strong>{pad(active + 1, lang)}</strong> {h.stationsCount(total)}</div>
            </div>
            <div className="progress-track"><span style={{ width: `${((active + 1) / stations.length) * 100}%` }} /></div>

            <div className="station-layout">
              <nav className="station-list" aria-label={h.stationsLabel}>
                {phases.map((ph) => (
                  <div className="phase" key={ph.title}>
                    <h3>{ph.title}</h3>
                    <ol>
                      {ph.items.map((i) => (
                        <li key={stations[i].id}>
                          <button className={`station ${active === i ? 'selected' : ''} ${i < active ? 'done' : ''}`} onClick={() => go(i)} aria-current={active === i ? 'step' : undefined}>
                            <span className="station-number">{num(i + 1, lang)}</span>
                            <span>{stationText(stations[i].id, lang).title}</span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </nav>

              <article className="detail-card" aria-live="polite">
                <div className="detail-kicker"><b>{text.phase}</b><span>{pad(active + 1, lang)} {h.of(total)}</span></div>
                <h3>{text.title}</h3>
                <p className="detail-question">{text.question}</p>
                <p className="detail-summary">{text.summary}</p>
                <ol className="detail-steps">{text.steps.map((x) => <li key={x}>{x}</li>)}</ol>
                {(deadline || text.location) && (
                  <div className="next-info">
                    {deadline ? <CalendarDays {...ICON} /> : <MapPin {...ICON} />}
                    <div>
                      <small>{deadline ? h.deadline : h.location}</small>
                      <strong>{deadline ? `${text.deadline} · ${fmt(at(deadline.at), lang, { weekday: 'short', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}` : text.location}</strong>
                    </div>
                  </div>
                )}
                {ON_MAP.has(station.id) && <Link className="text-link on-map" href="/stadium">{h.onMap}</Link>}
                <div className="controls">
                  <button className="back" onClick={() => go(active - 1)} disabled={active === 0}><Back {...ICON} /> {h.prev}</button>
                  <button className="forward" onClick={() => go(active + 1)} disabled={active === stations.length - 1}>{h.nextStation} <Forward {...ICON} /></button>
                </div>
              </article>
            </div>
          </section>
        </main>
      </div>
      <footer>
        <p className="shell">{lang === 'ar' ? meta.note : englishNote}</p>
        <div className="brand-line" />
      </footer>
    </>
  );
}
