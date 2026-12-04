import { useEffect, useState } from 'react';
import Shell, { Loading } from '../components/Shell';
import Icon, { Play } from '../components/Icon';
import { fmtDay, fmtTime, loadLive } from '../lib/data';

export default function Live() {
  const [rows, setRows] = useState(null);
  useEffect(() => { loadLive().then(setRows); }, []);
  const live = (rows || []).filter((s) => s.status === 'live');
  const up = (rows || []).filter((s) => s.status === 'scheduled');
  const rec = (rows || []).filter((s) => s.status === 'ended' && s.recording_url);
  return (
    <Shell title="Live classes" sub="Join from here. Missed one? Watch the recording.">
      {!rows ? <Loading /> : (
        <div className="page" style={{ flexDirection: 'column', alignItems: 'stretch', maxWidth: 900 }}>
          {!live.length && !up.length && !rec.length && <div className="card empty">No live classes scheduled. They appear here as soon as one is set.</div>}
          {live.map((s) => (
            <section key={s.id} className="card pad" style={{ borderTop: '3px solid var(--green)' }}>
              <div className="eyebrow" style={{ fontSize: 11, color: 'var(--green)' }}>● Happening now</div>
              <b style={{ display: 'block', fontSize: 18, margin: '6px 0 2px' }}>{s.title}</b>
              <div className="muted small" style={{ marginBottom: 12 }}>{s.course_title}</div>
              {s.meet_url && <a className="btn" href={s.meet_url} target="_blank" rel="noopener"><Icon name="video" color="#fff" />Join class</a>}
            </section>
          ))}
          {up.length > 0 && <h2 style={{ fontSize: 20 }}>Upcoming</h2>}
          {up.map((s) => (
            <section key={s.id} className="card pad row" style={{ gap: 16 }}>
              {s.scheduled_at && <div style={{ width: 60, textAlign: 'center', borderRight: '1px solid var(--stone-soft)', paddingRight: 14 }}>
                <div className="small" style={{ fontWeight: 700, color: 'var(--red)' }}>{new Date(s.scheduled_at).toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase()}</div>
                <div style={{ fontFamily: 'var(--display)', fontSize: 24 }}>{new Date(s.scheduled_at).getDate()}</div>
                <div className="small muted">{fmtTime(s.scheduled_at)}</div>
              </div>}
              <div style={{ flex: 1 }}><b>{s.title}</b><div className="muted small">{s.course_title}{s.scheduled_at ? '' : ' · Time to be confirmed'}</div></div>
              <span className="small muted">The Join button appears when the class starts.</span>
            </section>
          ))}
          {rec.length > 0 && <h2 style={{ fontSize: 20 }}>Recordings</h2>}
          {rec.map((s) => (
            <a key={s.id} href={s.recording_url} target="_blank" rel="noopener" className="card row" style={{ padding: 10, gap: 12 }}>
              <span style={{ width: 80, height: 52, borderRadius: 'var(--r)', background: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Play size={18} /></span>
              <div><b>{s.title}</b><div className="small muted">{s.scheduled_at ? `${fmtDay(s.scheduled_at)} · ${fmtTime(s.scheduled_at)}` : 'Recording'}</div></div>
            </a>
          ))}
        </div>
      )}
    </Shell>
  );
}
