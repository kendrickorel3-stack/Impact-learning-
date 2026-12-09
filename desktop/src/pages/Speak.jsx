import { useEffect, useRef, useState } from 'react';
import Shell, { Loading } from '../components/Shell';
import Icon from '../components/Icon';
import { useAuth } from '../lib/auth';
import { loadMyCourses, siteUrl } from '../lib/data';
import { BCP47, DAILY_GOAL, PERSONA, TIERS, coach, listenOnce, loadScenarios, recordOnce, recorderSupported, loadSpeakStats, markMastered, speakCourses, speechSupported } from '../lib/speak';

const norm = (w) => w.toLowerCase().replace(/[.,!?;:«»"“”¿¡]/g, '');
// Words the learner said that the corrected sentence does not contain.
function Marked({ text, correction }) {
  const good = new Set((correction?.corrected || '').split(/\s+/).map(norm));
  return <>{text.split(/\s+/).map((w, i) => <span key={i} className={correction && !good.has(norm(w)) ? 'bad' : ''}>{w} </span>)}</>;
}

async function playSpeech(fields, text, speed = 'normal') {
  try { const r = await coach({ action: 'listen', ...fields, text, speed }); if (r.url) await new Audio(r.url).play(); } catch { /* audio is optional */ }
}

export default function Speak() {
  const { session, firstName } = useAuth();
  const uid = session.user.id;
  const [courses, setCourses] = useState(null);
  const [sel, setSel] = useState(0);
  const [scen, setScen] = useState([]);
  const [stats, setStats] = useState(null);
  const [scene, setScene] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [mission, setMission] = useState({ text: '', done: false });
  const [state, setState] = useState('idle'); // idle | thinking | listening
  const [partial, setPartial] = useState('');
  const [typed, setTyped] = useState('');
  const [hints, setHints] = useState(null);
  const [recap, setRecap] = useState(null);
  const [err, setErr] = useState(null);
  const rec = useRef(null), box = useRef(null), t0 = useRef(0), msgsRef = useRef([]);

  useEffect(() => { loadMyCourses(uid).then((m) => setCourses(speakCourses(m))); }, [uid]);
  const c = courses?.[sel];
  const persona = c ? PERSONA[c.language] || 'your tutor' : '';
  const tier = c ? TIERS[c.language] || 'listen' : 'listen';
  // Windows app: record and transcribe on the server. Browser preview: Chrome's speech recognition.
  const desktopMic = recorderSupported();
  const canMic = !!c && tier !== 'listen' && (desktopMic || (speechSupported() && BCP47[c.language]));
  useEffect(() => {
    if (!c) return;
    setScene(null); setMsgs([]); msgsRef.current = []; setRecap(null);
    loadScenarios(c.language).then(setScen);
    loadSpeakStats(uid, c.language).then(setStats);
  }, [c?.course_id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }); }, [msgs.length, partial]);

  const base = c ? { course_id: c.course_id } : {};
  const fields = (sc = scene, ms = mission) => ({ ...base, scenario: sc?.text || '', mission: ms.text, mood: 'friendly', first_name: firstName, history: JSON.stringify(msgsRef.current.map((m) => ({ role: m.role, text: m.text }))) });
  const push = (m) => { msgsRef.current = [...msgsRef.current, m]; setMsgs(msgsRef.current); return msgsRef.current.length - 1; };

  async function begin(sc) {
    const ms = { text: sc.translation || '', done: false };
    setScene(sc); setMission(ms); msgsRef.current = []; setMsgs([]); setRecap(null); setHints(null); setErr(null); setState('thinking');
    try {
      const r = await coach({ action: 'converse_text', ...fields(sc, ms), open: true, seconds: 1 });
      push({ role: 'tutor', text: r.reply, hint: r.english_hint });
      playSpeech(base, r.reply);
    } catch (e) { setErr(e.message); }
    setState('idle');
  }

  async function send(text, secs) {
    if (!text) return;
    const you = push({ role: 'you', text });
    setState('thinking'); setHints(null); setErr(null);
    try {
      const r = await coach({ action: 'converse_text', ...fields(), text, seconds: Math.max(2, secs) });
      if (r.no_speech) { setErr(r.error); setState('idle'); return; }
      msgsRef.current = msgsRef.current.map((m, i) => (i === you ? { ...m, correction: r.correction } : m)); setMsgs(msgsRef.current);
      if (r.mission_done) setMission((m) => ({ ...m, done: true }));
      push({ role: 'tutor', text: r.reply, hint: r.english_hint });
      playSpeech(base, r.reply);
    } catch (e) { setErr(e.message); if (e.limit) finish(); }
    setState('idle');
  }

  async function toggleMic() {
    if (state === 'listening') { rec.current?.stop(); if (desktopMic) setPartial('Working out what you said…'); return; }
    if (state !== 'idle' || !scene) return;
    setErr(null); setPartial(''); setState('listening'); t0.current = Date.now();
    try {
      rec.current = desktopMic ? recordOnce(c.course_id) : listenOnce(BCP47[c.language], setPartial);
      if (desktopMic) setPartial('Listening… press Space or the mic again when you finish.');
      const text = await rec.current.done;
      setPartial(''); setState('idle');
      if (text) send(text, Math.round((Date.now() - t0.current) / 1000)); else setErr('Nothing was heard. Try again a little closer to the microphone.');
    } catch (e) { setPartial(''); setState('idle'); setErr(e.message); }
  }

  async function finish() {
    setRecap('loading');
    try { setRecap(await coach({ action: 'recap', ...fields(), mission_done: mission.done })); } catch (e) { setRecap(null); setErr(e.message); }
  }
  async function hint() {
    setHints('loading');
    try { const r = await coach({ action: 'hint', ...fields() }); setHints(r.suggestions || []); } catch (e) { setHints(null); setErr(e.message); }
  }

  // Space toggles the microphone (not while typing).
  useEffect(() => {
    const h = (e) => { if (e.key === ' ' && !/input|textarea|button/i.test(e.target.tagName) && canMic && scene) { e.preventDefault(); toggleMic(); } };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  });

  if (!courses) return <Shell title="Speak studio"><Loading /></Shell>;
  if (!c) return (
    <Shell title="Speak studio" sub="Practise speaking with an AI tutor">
      <div className="page"><section className="dark" style={{ maxWidth: 640 }}>
        <h2 style={{ fontSize: 24, marginBottom: 6 }}>Speak with your AI tutor</h2>
        <p style={{ color: 'var(--muted-dark)' }}>Speaking practice is included with every language course. Enrol in one to unlock it.</p>
        <a className="btn amber" href={siteUrl('/languages.html')} target="_blank" rel="noopener">See language courses</a>
      </section></div>
    </Shell>
  );

  const mins = stats ? Math.round(stats.todaySecs / 60) : 0;
  const fixes = msgs.filter((m) => m.correction);
  return (
    <Shell title="Speak studio" sub={`${c.language} with ${persona}${stats ? ` · ${mins} of ${DAILY_GOAL / 60} min today · ${stats.streak}-day streak` : ''}`}>
      <div className="page" style={{ gap: 20, paddingTop: 20 }}>
        <nav aria-label="Scenarios" style={{ flex: '1 1 230px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {courses.length > 1 && (
            <select aria-label="Language course" value={sel} onChange={(e) => setSel(Number(e.target.value))} style={{ minHeight: 42, padding: '0 10px', border: '1px solid var(--stone)', borderRadius: 'var(--r)', background: '#fff' }}>
              {courses.map((x, i) => <option key={x.course_id} value={i}>{x.title}</option>)}
            </select>
          )}
          <div className="eyebrow muted" style={{ fontSize: 11, padding: '0 4px' }}>Scenarios</div>
          {scen.length === 0 && <div className="muted small" style={{ padding: '0 4px' }}>No scenarios for {c.language} yet.</div>}
          {scen.map((s) => (
            <button key={s.id} className={`scen ${scene?.id === s.id ? 'on' : ''}`} onClick={() => begin(s)} disabled={tier === 'listen' || state !== 'idle'}>
              <b>{s.topic || s.text}</b>{s.translation && <span className="small muted">{s.translation}</span>}
            </button>
          ))}
          {tier !== 'full' && <div className="small" style={{ background: 'var(--amber-soft)', padding: 10, borderRadius: 'var(--r)' }}>{tier === 'beta' ? `Speech checking for ${c.language} is in beta.` : `Conversation for ${c.language} is not available yet.`}</div>}
        </nav>

        <main className="card chat" style={{ flex: '999 1 480px', minWidth: 0 }}>
          <div className="row" style={{ padding: '14px 18px', borderBottom: '1px solid var(--stone-soft)' }}>
            <span className="avatar" style={{ width: 40, height: 40, fontFamily: 'var(--display)', fontSize: 18 }}>{persona[0]}</span>
            <div style={{ flex: 1 }}><b>{persona}{scene ? ` · ${scene.topic || ''}` : ''}</b><div className="small muted">{c.cefr ? `${c.cefr} · ` : ''}{c.level} · speaks at your level and corrects gently</div></div>
            {scene && msgs.length > 1 && <button className="btn plain" onClick={finish}>Finish & recap</button>}
          </div>
          {mission.text && <div className="small" style={{ padding: '8px 18px', background: mission.done ? '#E6F3E8' : 'var(--blue-soft)', fontWeight: 600 }}>{mission.done ? 'Mission complete! Keep chatting or finish.' : `Mission: ${mission.text}`}</div>}
          <div className="msgs" ref={box}>
            {!scene && <div className="empty">Pick a scenario on the left to start a conversation with {persona}.</div>}
            {msgs.map((m, i) => (
              <div key={i} style={{ display: 'contents' }}>
                <div className={`bubble ${m.role === 'you' ? 'you' : ''}`}>
                  {m.role === 'you' ? <Marked text={m.text} correction={m.correction} /> : m.text}
                  {m.hint && <div className="small muted" style={{ marginTop: 4 }}>{m.hint}</div>}
                  {m.role === 'tutor' && <button className="stamp" style={{ display: 'block', marginTop: 6 }} onClick={() => playSpeech(base, m.text)}>Play again</button>}
                </div>
                {m.correction && <div className="bubble fix"><b>Better:</b> {m.correction.corrected}{m.correction.explanation && <div className="small muted" style={{ marginTop: 2 }}>{m.correction.explanation}</div>}</div>}
              </div>
            ))}
            {partial && <div className="bubble you" style={{ opacity: 0.6 }}>{partial}</div>}
            {state === 'thinking' && <div className="small muted">{persona} is thinking…</div>}
            {recap === 'loading' && <div className="small muted">{persona} is writing your recap…</div>}
            {recap && recap !== 'loading' && (
              <div className="card pad" style={{ background: 'var(--paper)' }}>
                <b>Recap · {'★'.repeat(recap.score || 0)}{'☆'.repeat(Math.max(0, 5 - (recap.score || 0)))}</b>
                <p style={{ margin: '6px 0' }}>{recap.summary}</p>
                {!!recap.good?.length && <><b className="small">What you did well</b><ul>{recap.good.map((g, k) => <li key={k}>{g}</li>)}</ul></>}
                {!!recap.new_words?.length && <><b className="small">New words</b><ul>{recap.new_words.map((w, k) => <li key={k}><b>{w.word}</b> – {w.meaning}</li>)}</ul></>}
                {recap.next_step && <p className="small"><b>Next step:</b> {recap.next_step}</p>}
              </div>
            )}
            {err && <div className="err">{err}</div>}
          </div>
          {hints && hints !== 'loading' && hints.length > 0 && (
            <div className="row" style={{ flexWrap: 'wrap', padding: '0 18px 12px', gap: 6 }}>
              {hints.map((h, i) => <button key={i} className="chip" style={{ border: '1px solid var(--stone)', background: '#fff' }} onClick={() => playSpeech(base, h, 'slow')}>{h}</button>)}
            </div>
          )}
          <div className="composer">
            {canMic && <button className={`mic ${state === 'listening' ? 'on' : ''}`} aria-label={state === 'listening' ? 'Stop listening' : 'Speak'} onClick={toggleMic} disabled={!scene || state === 'thinking'}><Icon name="mic" size={26} color={state === 'listening' ? '#fff' : '#0F1B3C'} width={2} /></button>}
            <form style={{ flex: 1, display: 'flex', gap: 8 }} onSubmit={(e) => { e.preventDefault(); const v = typed.trim(); setTyped(''); send(v, Math.max(2, Math.round(v.length / 8))); }}>
              <input aria-label="Type your reply" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={!scene || state !== 'idle'}
                placeholder={!scene ? 'Pick a scenario to begin' : canMic ? 'Press Space to speak, or type here' : 'Type your reply in ' + c.language} />
              <button className="btn" disabled={!typed.trim() || state !== 'idle'}>Send</button>
            </form>
            <button className="btn plain" onClick={hint} disabled={!scene || state !== 'idle'}>{hints === 'loading' ? '…' : 'Hint'}</button>
          </div>
        </main>

        <aside className="col-side" style={{ flex: '1 1 290px' }}>
          <section className="card pad">
            <b>This session</b>
            <div className="row" style={{ margin: '12px 0', gap: 16 }}>
              <div><div style={{ fontFamily: 'var(--display)', fontSize: 26 }}>{msgs.filter((m) => m.role === 'you').length}</div><div className="small muted">replies</div></div>
              <div><div style={{ fontFamily: 'var(--display)', fontSize: 26, color: fixes.length ? 'var(--red)' : 'var(--ink)' }}>{fixes.length}</div><div className="small muted">corrections</div></div>
              <div><div style={{ fontFamily: 'var(--display)', fontSize: 26 }}>{stats?.avg != null ? `${stats.avg}%` : '–'}</div><div className="small muted">read-along avg</div></div>
            </div>
            {fixes.map((m, i) => <div key={i} className="small" style={{ padding: '8px 0', borderTop: '1px solid var(--stone-soft)' }}><s className="muted">{m.correction.original || m.text}</s><div><b>{m.correction.corrected}</b></div></div>)}
          </section>
          <section className="card pad">
            <div className="between" style={{ marginBottom: 6 }}><b>Words to fix</b><span className="small muted">{stats?.words.length || 0} left</span></div>
            {(stats?.words || []).slice(0, 8).map((w) => (
              <div key={w.word} className="row" style={{ padding: '8px 0', borderTop: '1px solid var(--stone-soft)' }}>
                <button className="iconbtn" style={{ width: 34, height: 34, borderRadius: '50%' }} aria-label={`Hear ${w.word}`} onClick={() => playSpeech(base, w.word, 'slow')}><Icon name="speaker" size={14} fill="#0F1B3C" width={0} /></button>
                <div style={{ flex: 1 }}><b>{w.word}</b><div className="small muted">missed {w.misses}×</div></div>
                <button className="stamp" onClick={async () => { await markMastered(uid, c.language, w.word); setStats({ ...stats, words: stats.words.filter((x) => x.word !== w.word) }); }}>Got it</button>
              </div>
            ))}
            {stats && !stats.words.length && <div className="small muted">Nothing to fix. Nice work!</div>}
          </section>
        </aside>
      </div>
    </Shell>
  );
}
