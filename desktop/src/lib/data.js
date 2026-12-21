import { supabase } from './supabase';
import { SITE, BUNNY_CDN } from './config';

export const siteUrl = (path) => SITE + path;

// Opens a website page signed in: an app window on the PC, a new tab in a browser.
export async function openWeb(path) {
  if (window.impact?.openWeb) {
    const { data } = await supabase.auth.getSession();
    const s = data.session;
    return window.impact.openWeb(path, s?.access_token || '', s?.refresh_token || '');
  }
  window.open(siteUrl(path), '_blank', 'noopener');
  return true;
}
export const videoUrl = (id) => (id ? `https://${BUNNY_CDN}/${id}/playlist.m3u8` : null);
export const thumbUrl = (id) => (id ? `https://${BUNNY_CDN}/${id}/thumbnail.jpg` : null);

const TINT = [['lang', '#A6472E'], ['data', '#3454D1'], ['tech', '#1855D6'], ['lab', '#0E8A7D'], ['agri', '#4C8C1F']];
export const tintFor = (slug = '') => (TINT.find(([k]) => slug.toLowerCase().includes(k)) || [0, '#1855D6'])[1];

// Enrolled courses with progress (same rules as the website and the app).
export async function loadMyCourses(uid) {
  const { data: enr, error } = await supabase.from('enrollments')
    .select('course_id, status, expires_at, courses (id, slug, title, category_slug, access_days, level, instructor_name, language, cefr)')
    .eq('learner_id', uid).eq('status', 'active');
  if (error || !enr?.length) return [];
  const ids = enr.map((e) => e.course_id);
  const [{ data: lessons }, { data: progress }] = await Promise.all([
    supabase.from('lessons').select('id, course_id').in('course_id', ids),
    supabase.from('lesson_progress').select('lesson_id').eq('learner_id', uid),
  ]);
  const done = new Set((progress || []).map((p) => p.lesson_id));
  const total = {}, got = {};
  (lessons || []).forEach((l) => {
    total[l.course_id] = (total[l.course_id] || 0) + 1;
    if (done.has(l.id)) got[l.course_id] = (got[l.course_id] || 0) + 1;
  });
  const now = Date.now();
  return enr.filter((e) => e.courses).map((e) => {
    const c = e.courses, t = total[e.course_id] || 0, d = got[e.course_id] || 0;
    const expired = !!e.expires_at && new Date(e.expires_at).getTime() < now;
    const daysLeft = e.expires_at ? Math.ceil((new Date(e.expires_at).getTime() - now) / 86400000) : null;
    // Language courses and timed-access courses run in the website's class hub, not lesson by lesson.
    const classHub = c.category_slug === 'languages' || !!c.access_days || t === 0;
    return { course: c, expired, daysLeft, done: d, total: t, pct: t ? Math.round((d / t) * 100) : 0, classHub, expiresAt: e.expires_at };
  });
}

// Modules, lessons and the learner's progress for one course.
export async function loadCourse(courseId, uid) {
  const [{ data: course }, { data: modules }, { data: lessons }, { data: progress }] = await Promise.all([
    supabase.from('courses').select('id, slug, title, category_slug, level, instructor_name').eq('id', courseId).maybeSingle(),
    supabase.from('modules').select('id, title, sort_order').eq('course_id', courseId).order('sort_order'),
    supabase.from('lessons').select('id, module_id, title, kind, video_id, content, duration_minutes, sort_order').eq('course_id', courseId).order('sort_order'),
    supabase.from('lesson_progress').select('lesson_id').eq('learner_id', uid),
  ]);
  return { course, modules: modules || [], lessons: lessons || [], done: new Set((progress || []).map((p) => p.lesson_id)) };
}

export async function markDone(uid, lessonId) {
  const { error } = await supabase.from('lesson_progress').insert({ learner_id: uid, lesson_id: lessonId });
  return !error || /duplicate/i.test(error.message);
}

export async function loadQuiz(lessonId) {
  const { data } = await supabase.from('quiz_questions').select('id, question, options, correct_index').eq('lesson_id', lessonId).order('sort_order');
  return data || [];
}

// Entitlement and join-link timing are decided in the database.
export async function loadLive() {
  const { data, error } = await supabase.rpc('my_live_classes');
  return error ? [] : data || [];
}

// Notes pinned to a moment in a lesson (table lesson_notes, owner-only RLS).
export const notes = {
  list: async (lessonId) => (await supabase.from('lesson_notes').select('id, at_seconds, body, created_at').eq('lesson_id', lessonId).order('created_at', { ascending: false })).data || [],
  add: async (lessonId, at, body) => {
    const { data, error } = await supabase.from('lesson_notes').insert({ lesson_id: lessonId, at_seconds: Math.max(0, Math.floor(at)), body }).select('id, at_seconds, body, created_at').single();
    if (error) throw new Error('Could not save the note. Check your connection.');
    return data;
  },
  remove: (id) => supabase.from('lesson_notes').delete().eq('id', id),
};
// Last playback position is kept on this computer.
const k = (uid, what, id) => `impact:${uid}:${what}:${id}`;
export const resume = {
  get: (uid) => { try { return JSON.parse(localStorage.getItem(k(uid, 'resume', 'last')) || 'null'); } catch { return null; } },
  set: (uid, v) => localStorage.setItem(k(uid, 'resume', 'last'), JSON.stringify(v)),
};

export const fmtClock = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true });
export const fmtDay = (iso) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

// ---------- Language programme: each language has 6 books (CEFR A1–C2), each paid for separately ----------
export const BOOKS = [
  { cefr: 'A1', book: 'Book One', name: 'Beginner' },
  { cefr: 'A2', book: 'Book Two', name: 'Elementary' },
  { cefr: 'B1', book: 'Book Three', name: 'Intermediate' },
  { cefr: 'B2', book: 'Book Four', name: 'Upper-Intermediate' },
  { cefr: 'C1', book: 'Book Five', name: 'Advanced' },
  { cefr: 'C2', book: 'Book Six', name: 'Proficient' },
];
export const MODULES_PER_BOOK = 30;
export const LESSONS_PER_BOOK = 300;
export const fmtPrice = (p) => (Number(p) > 0 ? '₦' + Number(p).toLocaleString('en-US') : 'Free');

// Every language with its 6 books. A book not yet published shows as "coming soon".
// Courses this person may open without paying: every course for an admin,
// the courses they are assigned to for a tutor.
async function staffAccess() {
  const { data: { session } } = await supabase.auth.getSession();
  const uid = session?.user?.id;
  if (!uid) return { all: false, ids: new Set() };
  const [{ data: p }, { data: t }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', uid).maybeSingle(),
    supabase.from('course_tutors').select('course_id').eq('tutor_id', uid),
  ]);
  return { all: p?.role === 'admin', ids: new Set((t || []).map((r) => r.course_id)) };
}

export async function loadLanguagePrograms(mine = []) {
  const { data } = await supabase.from('courses')
    .select('id, slug, title, summary, language, cefr, price, access_days')
    .eq('status', 'published').not('language', 'is', null).not('cefr', 'is', null);
  const owned = new Map((mine || []).map((m) => [m.course.id, m]));
  const staff = await staffAccess();
  const by = {};
  (data || []).forEach((c) => { (by[c.language] ||= {})[c.cefr] = c; });
  return Object.keys(by).sort().map((language) => {
    const books = BOOKS.map((b) => {
      const c = by[language][b.cefr];
      const m = c ? owned.get(c.id) : null;
      const isStaff = !!c && (staff.all || staff.ids.has(c.id));
      return {
        ...b, language, title: `${b.name} ${language}`, course: c || null, mine: m || null,
        state: !c ? 'soon' : m && !m.expired ? 'owned' : isStaff ? 'tutor' : m ? 'expired' : 'locked', pct: m?.pct || 0,
        classPath: c ? `/class.html?course=${encodeURIComponent(c.slug)}` : null,
        buyUrl: c ? siteUrl(`/course.html?slug=${encodeURIComponent(c.slug)}`) : null,
      };
    });
    return { language, books, owned: books.filter((b) => b.state === 'owned').length };
  });
}
