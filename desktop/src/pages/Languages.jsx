import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Shell, { Loading } from '../components/Shell';
import Icon from '../components/Icon';
import { useAuth } from '../lib/auth';
import { LESSONS_PER_BOOK, MODULES_PER_BOOK, fmtPrice, loadLanguagePrograms, loadMyCourses, openWeb } from '../lib/data';
import { CourseLink } from './Dashboard';

const STATE = {
  owned: ['var(--green)', 'Yours'],
  expired: ['var(--red)', 'Access ended'],
  locked: ['var(--blue)', 'Locked'],
  tutor: ['var(--amber-deep)', 'Locked for students · tutor access'],
  soon: ['var(--soft)', 'Coming soon'],
};

function Book({ b }) {
  const [color, label] = STATE[b.state];
  const own = b.state === 'owned';
  return (
    <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10, opacity: b.state === 'soon' ? 0.6 : 1 }}>
      <div className="row" style={{ gap: 14 }}>
        <div className="tile" style={{ width: 56, height: 56, borderRadius: 'var(--r)', background: own ? 'var(--blue)' : 'var(--blue-soft)', color: own ? '#fff' : 'var(--blue-deep)', fontSize: 22, flexShrink: 0 }}>{b.cefr}</div>
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow" style={{ fontSize: 11, color }}>{label}</div>
          <b style={{ fontSize: 17 }}>{b.title}</b>
          <div className="muted small">{b.book} · {MODULES_PER_BOOK} modules · {LESSONS_PER_BOOK} lessons</div>
        </div>
      </div>
      {own && <div className="row"><div className="bar"><i style={{ width: `${b.pct}%` }} /></div><b className="small muted">{b.pct}%</b></div>}
      <div style={{ marginTop: 'auto' }}>
        {own && <CourseLink m={b.mine} className="btn ghost block">{b.pct ? 'Continue' : 'Start'}</CourseLink>}
        {b.state === 'tutor' && (
          <>
            <div className="small muted" style={{ marginBottom: 8 }}>Students pay {fmtPrice(b.course.price)}. You can open it free.</div>
            <a className="btn block" href={b.buyUrl} onClick={(e) => { e.preventDefault(); openWeb(b.classPath); }}>Open class (tutor access)</a>
          </>
        )}
        {(b.state === 'locked' || b.state === 'expired') && (
          <a className={`btn block ${b.state === 'locked' ? 'amber' : ''}`} href={b.buyUrl} target="_blank" rel="noopener">
            {b.state === 'locked' ? `Unlock this level · ${fmtPrice(b.course.price)}` : 'Renew this level'}
          </a>
        )}
      </div>
    </div>
  );
}

export default function Languages() {
  const { session } = useAuth();
  const { language } = useParams();
  const [list, setList] = useState(null);
  useEffect(() => { loadMyCourses(session.user.id).then(loadLanguagePrograms).then(setList); }, [session.user.id]);

  if (!list) return <Shell title="Languages"><Loading /></Shell>;
  if (!list.length) {
    return (
      <Shell title="Languages">
        <div className="page"><div className="card empty">Language courses are on the way. Each language will have six books, from Beginner (A1) to Proficient (C2).</div></div>
      </Shell>
    );
  }
  const cur = list.find((l) => l.language === language) || list.find((l) => l.owned) || list[0];
  return (
    <Shell title="Languages" sub="Six books per language, from Beginner (A1) to Proficient (C2). Pay for one level at a time.">
      <div className="page" style={{ flexWrap: 'nowrap' }}>
        <nav className="card" aria-label="Languages" style={{ width: 230, flexShrink: 0, padding: 8 }}>
          {list.map((l) => (
            <Link key={l.language} to={`/languages/${encodeURIComponent(l.language)}`} className="row"
              style={{ justifyContent: 'space-between', padding: '10px 12px', borderRadius: 'var(--r)', fontWeight: 600, background: l.language === cur.language ? 'var(--blue-soft)' : 'transparent', color: l.language === cur.language ? 'var(--blue-deep)' : 'var(--ink)' }}>
              <span className="row" style={{ gap: 8 }}><Icon name="globe" size={18} />{l.language}</span>
              <span className="small muted">{l.owned}/6</span>
            </Link>
          ))}
        </nav>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ background: 'var(--ink)', color: '#fff', borderColor: 'var(--ink)', padding: 22 }}>
            <div style={{ fontFamily: 'var(--display)', fontSize: 28 }}>{cur.language} programme</div>
            <div style={{ color: 'var(--muted-dark)', marginTop: 4 }}>6 books · {6 * MODULES_PER_BOOK} modules · {(6 * LESSONS_PER_BOOK).toLocaleString('en-US')} lessons</div>
            <div className="row" style={{ gap: 6, marginTop: 14 }}>
              {cur.books.map((b) => (
                <div key={b.cefr} style={{ flex: 1 }}>
                  <div style={{ height: 6, borderRadius: 3, background: b.state === 'owned' ? 'var(--amber)' : 'rgba(255,255,255,.18)' }} />
                  <div className="small" style={{ marginTop: 6, color: 'var(--muted-dark)' }}>{b.cefr} · {b.name}</div>
                </div>
              ))}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
            {cur.books.map((b) => <Book key={b.cefr} b={b} />)}
          </div>
        </div>
      </div>
    </Shell>
  );
}
