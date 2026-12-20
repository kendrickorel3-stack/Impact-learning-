import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Shell, { Loading, Tile } from '../components/Shell';
import Icon, { Play } from '../components/Icon';
import { useAuth } from '../lib/auth';
import { fmtClock, fmtDay, fmtTime, loadLive, loadMyCourses, resume, siteUrl, tintFor, openWeb } from '../lib/data';
import { DAILY_GOAL, loadSpeakStats, speakCourses } from '../lib/speak';

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
export const openPath = (m) => (m.classHub ? siteUrl(`/class.html?course=${encodeURIComponent(m.course.slug)}`) : `/course/${m.course.id}`);
export const flagFor = (m) => (m.expired ? ['var(--red)', 'Access ended'] : m.daysLeft !== null ? [m.daysLeft <= 14 ? 'var(--amber-deep)' : 'var(--blue)', `${m.daysLeft} day${m.daysLeft === 1 ? '' : 's'} left`] : !m.done ? ['#2E6B12', 'New'] : null);

export function CourseLink({ m, children, ...rest }) {
  const to = openPath(m);
  if (!to.startsWith('http')) return <Link to={to} {...rest}>{children}</Link>;
  const p = to.slice(siteUrl('').length);
  return <a href={to} onClick={(e) => { e.preventDefault(); openWeb(p); }} {...rest}>{children}</a>;
}

function Week({ live, mine }) {
  const days = useMemo(() => {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); // Monday
    return [...Array(7)].map((_, i) => {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const same = (iso) => { const x = new Date(iso); return x.toDateString() === d.toDateString(); };
      const ev = [
        ...live.filter((c) => c.scheduled_at && same(c.scheduled_at) && c.status !== 'ended').map((c) => ({ t: `${fmtTime(c.scheduled_at)} live`, s: c.title, bg: 'var(--red-soft)', fg: 'var(--red-deep)' })),
        ...mine.filter((m) => m.expiresAt && !m.expired && same(m.expiresAt)).map((m) => ({ t: 'Access ends', s: m.course.title, bg: 'var(--amber-soft)', fg: '#8A4A05' })),
      ];
      return { d, ev, today: d.toDateString() === new Date().toDateString() };
    });
  }, [live, mine]);
  return (
    <section>
      <div className="between" style={{ marginBottom: 12 }}>
        <h2 style={{ fontSize: 20 }}>This week</h2>
        <span className="muted small">{fmtDay(days[0].d)} – {fmtDay(days[6].d)}</span>
      </div>
      <div className="card week">
        {days.map(({ d, ev, today }) => (
          <div key={d.toISOString()} className={today ? 'today' : ''}>
            <div className="small" style={{ fontWeight: 700, color: today ? 'var(--blue)' : 'var(--soft)' }}>
              {d.toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase()} <span style={{ fontFamily: 'var(--display)', fontSize: 18, color: 'var(--ink)' }}>{d.getDate()}</span>
            </div>
            {ev.map((e, i) => <div key={i} className="ev" style={{ background: e.bg }}><b style={{ color: e.fg }}>{e.t}</b><span className="muted">{e.s}</span></div>)}
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Dashboard() {
  const { session, firstName } = useAuth();
  const uid = session.user.id;
  const [mine, setMine] = useState(null);
  const [live, setLive] = useState([]);
  const [speak, setSpeak] = useState(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    let on = true;
    (async () => {
      const [m, l] = await Promise.all([loadMyCourses(uid), loadLive()]);
      if (!on) return;
      setMine(m); setLive(l);
      const sc = speakCourses(m)[0];
      if (sc) { const st = await loadSpeakStats(uid, sc.language); if (on) setSpeak({ ...st, language: sc.language }); }
    })();
    return () => { on = false; };
  }, [uid]);

  const last = resume.get(uid);
  const active = mine && (mine.find((m) => !m.expired && last && m.course.id === last.courseId) || mine.find((m) => !m.expired));
  const shown = (mine || []).filter((m) => !q.trim() || m.course.title.toLowerCase().includes(q.trim().toLowerCase()));
  const next = live.filter((c) => c.status === 'live' || (c.status === 'scheduled' && c.scheduled_at && new Date(c.scheduled_at) > new Date()))
    .sort((a, b) => (a.status === 'live' ? -1 : b.status === 'live' ? 1 : new Date(a.scheduled_at) - new Date(b.scheduled_at)))[0];
  const ending = (mine || []).filter((m) => !m.expired && m.daysLeft !== null && m.daysLeft <= 14);
  const mins = speak ? Math.round(speak.todaySecs / 60) : 0, goal = DAILY_GOAL / 60;

  return (
    <Shell title={`${greet()}${firstName ? `, ${firstName}` : ''}`} sub={speak ? (mins >= goal ? 'Speaking goal done today. Well done!' : `You are ${goal - mins} minute${goal - mins === 1 ? '' : 's'} from today's speaking goal`) : new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
      search={q} onSearch={setQ}>
      {!mine ? <Loading /> : (
        <div className="page">
          <main className="col-main">
            {active ? (
              <section className="card" style={{ display: 'flex', flexWrap: 'wrap', overflow: 'hidden' }}>
                <div className="tile" style={{ flex: '1 1 300px', minHeight: 210, background: tintFor(active.course.category_slug), fontSize: 96, position: 'relative' }}>
                  {active.course.title[0]}
                  {last && last.courseId === active.course.id && last.at > 0 && (
                    <span style={{ position: 'absolute', left: 16, bottom: 14, display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(15,27,60,.85)', color: '#fff', fontFamily: 'var(--body)', fontSize: 12, fontWeight: 600, padding: '6px 10px', borderRadius: 'var(--r)' }}>
                      <Play size={12} />Paused at {fmtClock(last.at)} · {last.lessonTitle}
                    </span>
                  )}
                </div>
                <div style={{ flex: '1.3 1 340px', padding: 24, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="eyebrow" style={{ color: 'var(--blue)' }}>Pick up where you left off</div>
                  <h2 style={{ fontSize: 26 }}>{active.course.title}</h2>
                  <div className="muted">{active.total ? `${active.done} of ${active.total} lessons` : 'Class hub'}{active.course.instructor_name ? ` · ${active.course.instructor_name}` : ''}</div>
                  <div className="row" style={{ margin: '14px 0 18px' }}><div className="bar" style={{ height: 8 }}><i style={{ width: `${active.pct}%` }} /></div><b className="small">{active.pct}%</b></div>
                  <div className="row" style={{ flexWrap: 'wrap' }}>
                    <CourseLink m={active} className="btn"><Play />{active.done ? 'Resume' : 'Start learning'}</CourseLink>
                    {!active.classHub && <Link to={`/course/${active.course.id}`} className="btn plain">Course outline</Link>}
                  </div>
                </div>
              </section>
            ) : (
              <section className="card pad">
                <h2 style={{ fontSize: 22 }}>Start your first course</h2>
                <p className="muted">Browse languages, data, technology, laboratory and agriculture courses.</p>
                <a className="btn" href={siteUrl('/learning-hub.html')} target="_blank" rel="noopener">Browse courses</a>
              </section>
            )}

            <Week live={live} mine={mine} />

            <section>
              <h2 style={{ fontSize: 20, marginBottom: 12 }}>My courses</h2>
              {shown.length === 0 ? <div className="card empty">{q ? `No courses match “${q}”.` : 'You have not enrolled yet.'}</div> : (
                <div className="grid-courses">
                  {shown.map((m) => {
                    const f = flagFor(m);
                    return (
                      <CourseLink key={m.course.id} m={m} className="card" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                        <div className="tile" style={{ height: 96, background: tintFor(m.course.category_slug), fontSize: 44 }}>{m.course.title[0]}</div>
                        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {f && <div className="eyebrow" style={{ fontSize: 11, color: f[0] }}>{f[1]}</div>}
                          <b style={{ fontSize: 16 }}>{m.course.title}</b>
                          <span className="muted small">{m.total ? `${m.done} of ${m.total} lessons` : m.course.level || 'Class hub'}</span>
                          {!m.expired && <div className="row" style={{ marginTop: 8 }}><div className="bar"><i style={{ width: `${m.pct}%` }} /></div><b className="small muted">{m.pct}%</b></div>}
                        </div>
                      </CourseLink>
                    );
                  })}
                </div>
              )}
            </section>
          </main>

          <aside className="col-side">
            {speak && (
              <section className="dark">
                <div className="eyebrow" style={{ color: 'var(--amber)' }}>Speaking streak</div>
                <div className="row" style={{ alignItems: 'baseline', margin: '6px 0 2px' }}><span style={{ fontFamily: 'var(--display)', fontSize: 40 }}>{speak.streak}</span><span style={{ color: 'var(--muted-dark)' }}>day{speak.streak === 1 ? '' : 's'} in a row</span></div>
                <div className="small" style={{ color: 'var(--muted-dark)' }}>{mins} of {goal} min today</div>
                <div className="bar" style={{ margin: '12px 0 16px', background: 'rgba(255,255,255,.15)' }}><i style={{ width: `${Math.min(100, (mins / goal) * 100)}%`, background: 'var(--amber)' }} /></div>
                <Link to="/speak" className="btn amber block">Open Speak studio</Link>
              </section>
            )}
            {next && (
              <section className="card pad">
                <div className="eyebrow" style={{ fontSize: 11, color: next.status === 'live' ? 'var(--green)' : 'var(--red)' }}>{next.status === 'live' ? 'Happening now' : 'Next live class'}</div>
                <b style={{ display: 'block', fontSize: 16, margin: '6px 0 2px' }}>{next.title}</b>
                <div className="muted small" style={{ marginBottom: 12 }}>{next.scheduled_at ? `${fmtDay(next.scheduled_at)} · ${fmtTime(next.scheduled_at)}` : ''}{next.course_title ? ` · ${next.course_title}` : ''}</div>
                {next.status === 'live' && next.meet_url ? <a className="btn block" href={next.meet_url} target="_blank" rel="noopener">Join class</a> : <Link to="/live" className="btn ghost block">See all classes</Link>}
              </section>
            )}
            {speak && speak.words.length > 0 && (
              <section className="card pad">
                <div className="between" style={{ marginBottom: 10 }}><b>Words to fix</b><Link to="/speak" className="small" style={{ color: 'var(--blue)', fontWeight: 700 }}>Practise</Link></div>
                <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{speak.words.slice(0, 8).map((w) => <span key={w.word} className="chip" style={{ background: 'var(--red-soft)', color: 'var(--red-deep)' }}>{w.word}</span>)}</div>
              </section>
            )}
            {ending.map((m) => (
              <section key={m.course.id} className="card pad">
                <b>Access</b>
                <div className="muted small">{m.course.title} ends in <b style={{ color: 'var(--amber-deep)' }}>{m.daysLeft} day{m.daysLeft === 1 ? '' : 's'}</b>.</div>
                <a href={siteUrl(`/course.html?slug=${encodeURIComponent(m.course.slug)}`)} target="_blank" rel="noopener" className="small" style={{ display: 'inline-block', marginTop: 8, color: 'var(--blue)', fontWeight: 700 }}>Renew access</a>
              </section>
            ))}
          </aside>
        </div>
      )}
    </Shell>
  );
}
