import { supabase } from '../supabase';

export const TIERS = { French: 'full', German: 'full', Chinese: 'full', Portuguese: 'full', Yoruba: 'beta', Hausa: 'beta', Igbo: 'listen', 'Isoko/Urhobo': 'listen' };
export const PERSONA = { French: 'Am\u00E9lie', German: 'Lena', Chinese: 'Li Na', Portuguese: 'Ana', Yoruba: 'Mama Tola', Hausa: 'Malama Zainab', Igbo: 'Nne Chioma', 'Isoko/Urhobo': 'Mama Ese' };
export const LANGUAGES = Object.keys(TIERS);
export const DAILY_GOAL = 600; // seconds shown as the daily goal

// Language courses the learner has paid for and can still use.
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
    supabase.from('speaking_mistakes').select('word', { count: 'exact', head: true }).eq('learner_id', uid).eq('mastered', false).eq('language', language),
  ]);
  const days = u.data || [];
  const todaySecs = days.find((d) => d.day === lagos(new Date()))?.seconds || 0;
  const set = new Set(days.filter((d) => d.seconds > 0).map((d) => d.day));
  let cur = new Date();
  if (!set.has(lagos(cur))) cur = new Date(Date.now() - 86400000);
  let streak = 0;
  while (set.has(lagos(cur))) { streak += 1; cur = new Date(cur.getTime() - 86400000); }
  const scores = (t.data || []).map((x) => x.score).filter((s) => s != null);
  // Last 7 days, oldest first, for the streak dots.
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400000);
    return { key: lagos(d), label: d.toLocaleDateString('en-GB', { weekday: 'narrow', timeZone: 'Africa/Lagos' }), done: set.has(lagos(d)) };
  });
  return { todaySecs, streak, week, avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null, fix: m.count || 0 };
}

// Course titles say "Isoko"; the speaking coach and its scenarios use "Isoko/Urhobo".
function langKey(l) { return l === 'Isoko' || l === 'Urhobo' ? 'Isoko/Urhobo' : l; }
