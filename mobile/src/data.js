import { supabase } from './supabase';
import { PLAY } from './config';

// Enrolled courses with progress and access state (same logic as the website).
export async function loadMyCourses(userId) {
  const { data: enr, error } = await supabase.from('enrollments')
    .select('course_id, status, expires_at, courses (id, slug, title, category_slug, access_days, level, instructor_name, language, cefr)')
    .eq('learner_id', userId).eq('status', 'active');
  if (error || !enr?.length) return [];
  const ids = enr.map((e) => e.course_id);
  const [{ data: lessons }, { data: progress }] = await Promise.all([
    supabase.from('lessons').select('id, course_id').in('course_id', ids),
    supabase.from('lesson_progress').select('lesson_id').eq('learner_id', userId),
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
    const classHub = c.category_slug === 'languages' || !!c.access_days || t === 0;
    const q = encodeURIComponent(c.slug);
    return {
      course: c, expired, daysLeft, done: d, total: t, pct: t ? Math.round((d / t) * 100) : 0,
      path: expired ? `/course.html?slug=${q}` : classHub ? `/class.html?course=${q}` : `/learn.html?course=${q}`,
      cta: expired ? (PLAY ? 'View course' : 'Renew') : d ? 'Continue' : 'Start',
    };
  });
}

// Live classes for the learner's courses. Live classes are app-only.
export async function loadLive() {
  // Entitlement is decided in the database by my_live_classes():
  // an active paid enrolment on the course, or an open session. It
  // also withholds meet_url until a class is actually live, so a
  // join link cannot leak ahead of time.
  const { data, error } = await supabase.rpc('my_live_classes');
  if (error) return [];
  return data || [];
}

export const fmt = (iso) => new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// Paid prices are blank in the Google Play edition (see config.js).
export const fmtPrice = (p) => (Number(p) > 0 ? (PLAY ? '' : '\u20A6' + Number(p).toLocaleString('en-US')) : 'Free');

// Published courses with average rating (for Home).
export async function loadCatalog() {
  const { data } = await supabase.from('courses')
    .select('id, slug, title, summary, category_slug, instructor_name, level, price, thumbnail_url')
    .eq('status', 'published').order('created_at', { ascending: false }).limit(40);
  const list = data || [];
  if (!list.length) return [];
  const { data: rv } = await supabase.from('reviews').select('course_id, rating').in('course_id', list.map((c) => c.id));
  const agg = {};
  (rv || []).forEach((r) => { const a = agg[r.course_id] || (agg[r.course_id] = { s: 0, n: 0 }); a.s += r.rating; a.n += 1; });
  return list.map((c) => ({ ...c, rating: agg[c.id] ? Math.round((agg[c.id].s / agg[c.id].n) * 10) / 10 : null, ratingCount: agg[c.id]?.n || 0 }));
}

// One live announcement from Prof. Brilliant (table app_announcements; returns null if it does not exist yet).
export async function loadAnnouncement() {
  const { data, error } = await supabase.from('app_announcements').select('*').eq('active', true).order('created_at', { ascending: false }).limit(1);
  return error ? null : (data?.[0] || null);
}

export async function loadStats(uid) {
  const n = (t, extra) => { let q = supabase.from(t).select('id', { count: 'exact', head: true }).eq('learner_id', uid); if (extra) q = extra(q); return q.then((r) => r.count || 0); };
  const [courses, lessons, certs] = await Promise.all([n('enrollments', (q) => q.eq('status', 'active')), n('lesson_progress'), n('certificates')]);
  return { courses, lessons, certs };
}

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

// Every language with its 6 books. A book not yet published shows as "coming soon".
// `mine` is the result of loadMyCourses, so owned books carry progress and the right link.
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
  // languages that have at least one published book, in a stable order
  return Object.keys(by).sort().map((language) => {
    const books = BOOKS.map((b) => {
      const c = by[language][b.cefr];
      const m = c ? owned.get(c.id) : null;
      const q = c ? encodeURIComponent(c.slug) : '';
      const isStaff = !!c && (staff.all || staff.ids.has(c.id));
      const active = m && !m.expired;
      return {
        ...b, language, title: `${b.name} ${language}`, course: c || null,
        state: !c ? 'soon' : active ? 'owned' : isStaff ? 'tutor' : m ? 'expired' : 'locked',
        pct: m?.pct || 0,
        path: !c ? null : active ? m.path : isStaff ? `/class.html?course=${q}` : `/course.html?slug=${q}`,
      };
    });
    return { language, books, owned: books.filter((b) => b.state === 'owned').length, live: books.filter((b) => b.course).length };
  });
}
