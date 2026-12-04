import { useEffect, useState } from 'react';
import Shell, { Loading } from '../components/Shell';
import { useAuth } from '../lib/auth';
import { loadMyCourses, siteUrl, tintFor } from '../lib/data';
import { CourseLink, flagFor } from './Dashboard';

export default function Courses() {
  const { session } = useAuth();
  const [mine, setMine] = useState(null);
  const [q, setQ] = useState('');
  useEffect(() => { loadMyCourses(session.user.id).then(setMine); }, [session.user.id]);
  const shown = (mine || []).filter((m) => !q.trim() || m.course.title.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Shell title="My courses" sub={mine ? `${mine.length} enrolled` : ''} search={q} onSearch={setQ}>
      {!mine ? <Loading /> : (
        <div className="page" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          {shown.length === 0 ? <div className="card empty">{q ? `No courses match “${q}”.` : 'You have not enrolled yet.'}</div> : shown.map((m) => {
            const f = flagFor(m);
            return (
              <CourseLink key={m.course.id} m={m} className="card" style={{ display: 'flex', alignItems: 'center', gap: 16, padding: 16 }}>
                <div className="tile" style={{ width: 72, height: 72, borderRadius: 'var(--r)', background: tintFor(m.course.category_slug), fontSize: 34, flexShrink: 0 }}>{m.course.title[0]}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  {f && <div className="eyebrow" style={{ fontSize: 11, color: f[0] }}>{f[1]}</div>}
                  <b style={{ fontSize: 17 }}>{m.course.title}</b>
                  <div className="muted small">{[m.course.instructor_name, m.total ? `${m.done} of ${m.total} lessons` : 'Class hub', m.course.level].filter(Boolean).join(' · ')}</div>
                  {!m.expired && <div className="row" style={{ marginTop: 8, maxWidth: 420 }}><div className="bar"><i style={{ width: `${m.pct}%` }} /></div><b className="small muted">{m.pct}%</b></div>}
                </div>
                <span className={`btn ${m.expired ? '' : 'ghost'}`}>{m.expired ? 'Renew' : m.done ? 'Continue' : 'Start'}</span>
              </CourseLink>
            );
          })}
          <a className="btn plain" href={siteUrl('/learning-hub.html')} target="_blank" rel="noopener" style={{ alignSelf: 'flex-start' }}>Browse more courses</a>
        </div>
      )}
    </Shell>
  );
}
