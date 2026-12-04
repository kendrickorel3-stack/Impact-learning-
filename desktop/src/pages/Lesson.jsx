import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Shell, { Loading } from '../components/Shell';
import Icon, { Play } from '../components/Icon';
import { useAuth } from '../lib/auth';
import { fmtClock, loadCourse, loadQuiz, markDone, notes as notesStore, resume, videoUrl } from '../lib/data';

function Video({ lesson, start, onTime, vref }) {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(false); }, [lesson.id]);
  useEffect(() => {
    if (!on) return;
    const v = vref.current, url = videoUrl(lesson.video_id);
    let hls, gone = false;
    const seek = () => { if (start > 0) v.currentTime = start; };
    v.addEventListener('loadedmetadata', seek, { once: true });
    (async () => {
      if (v.canPlayType('application/vnd.apple.mpegurl')) v.src = url;
      else {
        const { default: Hls } = await import('hls.js'); // loaded only when a video plays
        if (gone) return;
        if (Hls.isSupported()) { hls = new Hls(); hls.loadSource(url); hls.attachMedia(v); } else v.src = url;
      }
      v.play().catch(() => {});
    })();
    return () => { gone = true; hls?.destroy(); };
  }, [on, lesson.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lesson.video_id) return <div className="player"><span style={{ color: 'var(--muted-dark)' }}>This lesson has no video. Read the notes below.</span></div>;
  return (
    <div className="player">
      {on ? <video ref={vref} controls onTimeUpdate={(e) => onTime(e.currentTarget.currentTime)} />
        : <button aria-label="Play lesson video" onClick={() => setOn(true)} style={{ width: 72, height: 72, borderRadius: '50%', border: 0, background: 'var(--amber)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Play size={28} color="#0F1B3C" /></button>}
      {!on && start > 0 && <span style={{ position: 'absolute', bottom: 14, color: '#fff', fontSize: 12, fontWeight: 600 }}>Resumes at {fmtClock(start)}</span>}
    </div>
  );
}

function Quiz({ lessonId }) {
  const [qs, setQs] = useState(null);
  const [picked, setPicked] = useState({});
  useEffect(() => { setQs(null); setPicked({}); loadQuiz(lessonId).then(setQs); }, [lessonId]);
  if (!qs) return <div className="spin" />;
  if (!qs.length) return <p className="muted">No quiz for this lesson.</p>;
  const right = qs.filter((q) => picked[q.id] === q.correct_index).length;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {qs.map((q, n) => (
        <div key={q.id}>
          <b>{n + 1}. {q.question}</b>
          {(q.options || []).map((o, i) => {
            const done = picked[q.id] !== undefined;
            const cls = done && i === q.correct_index ? 'right' : done && i === picked[q.id] ? 'wrong' : '';
            return <button key={i} className={`opt ${cls}`} disabled={done} onClick={() => setPicked({ ...picked, [q.id]: i })}>{o}</button>;
          })}
        </div>
      ))}
      {Object.keys(picked).length === qs.length && <div className="card pad"><b>{right} of {qs.length} correct.</b> The right answers are marked in green.</div>}
    </div>
  );
}

export default function Lesson() {
  const { courseId, lessonId } = useParams();
  const { session } = useAuth();
  const uid = session.user.id;
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('notes');
  const [t, setT] = useState(0);
  const [draft, setDraft] = useState('');
  const [mine, setMine] = useState([]);
  const [saving, setSaving] = useState(false);
  const [noteErr, setNoteErr] = useState(null);
  const vref = useRef(null), noteRef = useRef(null), lastSave = useRef(0);

  useEffect(() => { loadCourse(courseId, uid).then(setData); }, [courseId, uid]);
  const flat = useMemo(() => (data ? [...data.lessons] : []), [data]);
  const lesson = flat.find((l) => l.id === lessonId) || flat.find((l) => !data?.done.has(l.id)) || flat[0];
  const idx = lesson ? flat.indexOf(lesson) : -1;
  const last = resume.get(uid);
  const start = last && lesson && last.lessonId === lesson.id ? last.at : 0;

  useEffect(() => { if (lesson) { setMine([]); notesStore.list(lesson.id).then(setMine); setT(start); setTab(lesson.content ? 'notes' : 'quiz'); setNoteErr(null); } }, [lesson?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const onTime = useCallback((s) => {
    setT(s);
    if (Date.now() - lastSave.current > 5000) { lastSave.current = Date.now(); resume.set(uid, { courseId, lessonId: lesson.id, lessonTitle: lesson.title, at: Math.floor(s) }); }
  }, [uid, courseId, lesson]);

  // Keyboard: Space play/pause, J/L back/forward 10s, N new note. Ignored while typing.
  useEffect(() => {
    const h = (e) => {
      if (/input|textarea/i.test(e.target.tagName)) return;
      const v = vref.current;
      if (e.key === ' ' && v) { e.preventDefault(); v.paused ? v.play() : v.pause(); }
      else if ((e.key === 'j' || e.key === 'J') && v) v.currentTime = Math.max(0, v.currentTime - 10);
      else if ((e.key === 'l' || e.key === 'L') && v) v.currentTime += 10;
      else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); noteRef.current?.focus(); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  if (!data) return <Shell title="Lesson workspace"><Loading /></Shell>;
  const { course, modules, done } = data;
  if (!course) return <Shell title="Course not found"><div className="page"><div className="card empty">This course is not available to your account. <Link to="/courses" style={{ color: 'var(--blue)' }}>Back to my courses</Link></div></div></Shell>;
  const sub = `${course.title}${course.instructor_name ? ` · ${course.instructor_name}` : ''}`;
  if (!lesson) return <Shell title={course.title} sub={course.instructor_name}><div className="page"><div className="card empty" style={{ width: '100%' }}><h2 style={{ fontSize: 20, marginBottom: 6 }}>No lessons published yet</h2>Your tutor has not added lessons to this course. Check back soon, or join the live classes.</div></div></Shell>;

  const groups = [...modules.map((m) => ({ ...m, ls: flat.filter((l) => l.module_id === m.id) })), { id: 'none', title: 'Lessons', ls: flat.filter((l) => !l.module_id || !modules.some((m) => m.id === l.module_id)) }].filter((g) => g.ls.length);
  const isDone = done.has(lesson.id);
  const addNote = async () => {
    if (!draft.trim()) return;
    setNoteErr(null);
    try { const row = await notesStore.add(lesson.id, lesson.video_id ? t : 0, draft.trim()); setMine([row, ...mine]); setDraft(''); }
    catch (e) { setNoteErr(e.message); }
  };
  const delNote = async (id) => { await notesStore.remove(id); setMine(mine.filter((n) => n.id !== id)); };
  const finish = async () => {
    setSaving(true);
    if (!isDone && await markDone(uid, lesson.id)) done.add(lesson.id);
    setSaving(false);
    const nxt = flat[idx + 1];
    if (nxt) nav(`/course/${courseId}/${nxt.id}`); else setData({ ...data });
  };

  return (
    <Shell title="Lesson workspace" sub={sub}>
      <div className="page" style={{ gap: 20, paddingTop: 20 }}>
        <nav aria-label="Course outline" className="card outline">
          <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--stone-soft)' }}>
            <b>{course.title}</b>
            <div className="muted small">{flat.filter((l) => done.has(l.id)).length} of {flat.length} lessons</div>
          </div>
          {groups.map((g) => (
            <div key={g.id} style={{ padding: '10px 8px 6px' }}>
              <div className="eyebrow muted" style={{ fontSize: 11, padding: '0 8px 6px' }}>{g.title}</div>
              {g.ls.map((l) => (
                <Link key={l.id} to={`/course/${courseId}/${l.id}`} className={l.id === lesson.id ? 'on' : ''} aria-current={l.id === lesson.id ? 'page' : undefined}>
                  <span className={`dot ${done.has(l.id) ? 'done' : l.id === lesson.id ? 'cur' : ''}`}>{done.has(l.id) ? '✓' : ''}</span>
                  <span style={{ flex: 1 }}>{l.title}</span>
                  {l.duration_minutes ? <span className="small muted">{l.duration_minutes} min</span> : null}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <main style={{ flex: '999 1 520px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Video lesson={lesson} start={start} onTime={onTime} vref={vref} />
          <div className="between" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div>
              <div className="eyebrow" style={{ color: 'var(--blue)' }}>Lesson {idx + 1} of {flat.length}</div>
              <h2 style={{ fontSize: 24 }}>{lesson.title}</h2>
            </div>
            <div className="row">
              {idx > 0 && <Link className="btn plain" to={`/course/${courseId}/${flat[idx - 1].id}`}>Previous</Link>}
              <button className="btn" onClick={finish} disabled={saving}>{isDone ? (flat[idx + 1] ? 'Next lesson' : 'Completed') : flat[idx + 1] ? 'Mark done & next' : 'Mark as done'}</button>
            </div>
          </div>
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'notes'} onClick={() => setTab('notes')}>Lesson notes</button>
            <button role="tab" aria-selected={tab === 'quiz'} onClick={() => setTab('quiz')}>Quiz</button>
          </div>
          {tab === 'notes' ? <div className="prose">{lesson.content || <span className="muted">No notes for this lesson yet.</span>}</div> : <Quiz lessonId={lesson.id} />}
        </main>

        <aside className="col-side" style={{ flex: '1 1 280px' }}>
          <section className="card pad">
            <div className="between" style={{ marginBottom: 6 }}><b>My notes</b><span className="small" style={{ color: 'var(--teal)', fontWeight: 700 }}>SYNCED</span></div>
            <label htmlFor="note" className="small muted">{lesson.video_id ? `Note at ${fmtClock(t)}` : 'New note'}</label>
            <textarea id="note" ref={noteRef} className="note" rows={3} value={draft} onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addNote(); }}
              placeholder={lesson.video_id ? 'Type a note. It is pinned to this moment.' : 'Type a note'} />
            <button className="btn ghost block" onClick={addNote} disabled={!draft.trim()}>Save note <kbd style={{ marginLeft: 6 }}>Ctrl Enter</kbd></button>
            {noteErr && <div className="err" style={{ marginTop: 10 }}>{noteErr}</div>}
            {mine.map((n) => (
              <div key={n.id} style={{ padding: '10px 0', borderTop: '1px solid var(--stone-soft)', marginTop: 10 }}>
                <div className="between">
                  {lesson.video_id ? <button className="stamp" onClick={() => { if (vref.current) vref.current.currentTime = n.at_seconds; }}>{fmtClock(n.at_seconds)}</button> : <span />}
                  <button className="stamp" style={{ color: 'var(--soft)', fontWeight: 500 }} onClick={() => delNote(n.id)} aria-label="Delete note">Delete</button>
                </div>
                <div style={{ fontSize: 13, marginTop: 2, whiteSpace: 'pre-wrap' }}>{n.body}</div>
              </div>
            ))}
          </section>
          <div className="small muted row" style={{ flexWrap: 'wrap', gap: '6px 14px', padding: '0 4px' }}>
            <span><kbd>Space</kbd> play</span><span><kbd>N</kbd> new note</span><span><kbd>J</kbd> / <kbd>L</kbd> back / forward 10s</span>
          </div>
        </aside>
      </div>
    </Shell>
  );
}
