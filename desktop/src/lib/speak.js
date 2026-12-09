import { supabase } from './supabase';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config';

export const PERSONA = { French: 'Amélie', German: 'Lena', Chinese: 'Li Na', Portuguese: 'Ana', Yoruba: 'Mama Tola', Hausa: 'Malama Zainab', Igbo: 'Nne Chioma', 'Isoko/Urhobo': 'Mama Ese' };
export const TIERS = { French: 'full', German: 'full', Chinese: 'full', Portuguese: 'full', Yoruba: 'beta', Hausa: 'beta', Igbo: 'listen', 'Isoko/Urhobo': 'listen' };
// Browser speech-recognition language codes. Languages without one use typing.
export const BCP47 = { French: 'fr-FR', German: 'de-DE', Chinese: 'zh-CN', Portuguese: 'pt-PT', Yoruba: 'yo-NG', Hausa: 'ha-NG', Igbo: 'ig-NG' };
export const DAILY_GOAL = 600;

export function speakCourses(mine) {
  return (mine || []).filter((m) => !m.expired && m.course.category_slug === 'languages').map((m) => ({
    course_id: m.course.id, title: m.course.title, language: langKey(m.course.language || m.course.title.split(':')[0].trim()), level: m.course.level || 'Beginner', cefr: m.course.cefr || null,
  }));
}

const lagos = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });

export async function loadSpeakStats(uid, language) {
  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  const [u, t, m] = await Promise.all([
    supabase.from('speaking_usage').select('day, seconds').eq('learner_id', uid).order('day', { ascending: false }).limit(45),
    supabase.from('speaking_turns').select('score').eq('learner_id', uid).eq('mode', 'readalong').gte('created_at', since),
    supabase.from('speaking_mistakes').select('word, misses').eq('learner_id', uid).eq('mastered', false).eq('language', language).order('misses', { ascending: false }).limit(60),
  ]);
  const days = u.data || [];
  const todaySecs = days.find((d) => d.day === lagos(new Date()))?.seconds || 0;
  const set = new Set(days.filter((d) => d.seconds > 0).map((d) => d.day));
  let cur = new Date();
  if (!set.has(lagos(cur))) cur = new Date(Date.now() - 86400000);
  let streak = 0;
  while (set.has(lagos(cur))) { streak += 1; cur = new Date(cur.getTime() - 86400000); }
  const scores = (t.data || []).map((x) => x.score).filter((s) => s != null);
  return {
    todaySecs, streak, words: m.data || [],
    avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
  };
}

export async function loadScenarios(language) {
  const { data } = await supabase.from('speaking_prompts').select('id, topic, text, translation, level, position')
    .eq('language', language).eq('kind', 'scenario').eq('active', true).order('position');
  return data || [];
}

// Calls the speaking-coach server function (same one the mobile app uses).
export async function coach(fields) {
  const { data } = await supabase.auth.getSession();
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/speaking-coach`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${data.session?.access_token}`, apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
  } catch { throw new Error('No connection. Check your internet and try again.'); }
  let json = {};
  try { json = await res.json(); } catch { /* not json */ }
  if (!res.ok) { const e = new Error(json.error || 'Something went wrong. Please try again.'); e.limit = !!json.limit; throw e; }
  return json;
}

export async function markMastered(uid, language, word) {
  await supabase.from('speaking_mistakes').update({ mastered: true }).eq('learner_id', uid).eq('language', language).eq('word', word);
}

// One-shot browser speech recognition (Chrome, Edge). Resolves with the final text ('' if nothing heard).
// Chrome's speech service is not available inside the Windows app (Electron), so there the learner types.
export function speechSupported() { return typeof window !== 'undefined' && !window.impact?.isDesktop && !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
export function listenOnce(lang, onPartial) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const r = new SR();
  r.lang = lang; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  let text = '';
  const done = new Promise((resolve, reject) => {
    r.onresult = (e) => { text = Array.from(e.results).map((x) => x[0].transcript).join(' '); onPartial?.(text); };
    r.onerror = (e) => (e.error === 'no-speech' ? resolve('') : reject(new Error(e.error === 'not-allowed' ? 'Allow microphone access in your browser to speak.' : 'Speech recognition stopped. Try again.')));
    r.onend = () => resolve(text.trim());
  });
  r.start();
  return { done, stop: () => r.stop() };
}

// Course titles say "Isoko"; the speaking coach and its scenarios use "Isoko/Urhobo".
function langKey(l) { return l === 'Isoko' || l === 'Urhobo' ? 'Isoko/Urhobo' : l; }

// ---------- Windows app microphone: record, then the speaking coach turns it into text ----------
export function recorderSupported() {
  return typeof window !== 'undefined' && !!window.impact?.isDesktop && !!navigator.mediaDevices?.getUserMedia && typeof window.MediaRecorder !== 'undefined';
}

const MAX_RECORD_MS = 45000;

// Same shape as listenOnce: { done: Promise<text>, stop() }. Stops by itself after 45 seconds.
export function recordOnce(courseId) {
  let recorder = null, timer = null, stopped = false;
  const stop = () => { stopped = true; clearTimeout(timer); if (recorder?.state === 'recording') recorder.stop(); };
  const done = (async () => {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { throw new Error('Allow IMPACT to use your microphone: Windows Settings → Privacy & security → Microphone.'); }
    const type = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
    recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const ended = new Promise((resolve) => { recorder.onstop = resolve; });
    recorder.start();
    if (stopped) recorder.stop();
    timer = setTimeout(stop, MAX_RECORD_MS);
    await ended;
    stream.getTracks().forEach((t) => t.stop());
    const blob = new Blob(chunks, { type: 'audio/webm' });
    if (blob.size < 2000) return '';
    const fd = new FormData();
    fd.append('action', 'transcribe');
    fd.append('course_id', courseId);
    fd.append('file', blob, 'speech.webm');
    const r = await coachForm(fd);
    return r.no_speech ? '' : String(r.text || '').trim();
  })();
  return { done, stop };
}

async function coachForm(fd) {
  const { data } = await supabase.auth.getSession();
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/speaking-coach`, {
      method: 'POST', headers: { Authorization: `Bearer ${data.session?.access_token}`, apikey: SUPABASE_ANON_KEY }, body: fd,
    });
  } catch { throw new Error('No connection. Check your internet and try again.'); }
  let json = {};
  try { json = await res.json(); } catch { /* not json */ }
  if (!res.ok) { const e = new Error(json.error || 'Something went wrong. Please try again.'); e.limit = !!json.limit; throw e; }
  return json;
}
