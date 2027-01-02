import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { useAuth } from './AuthContext';
import { fmt, loadAnnouncement, loadLive, loadMyCourses } from './data';
import { PLAY } from './config';
import { scheduleAuto } from './localReminders';

const Ctx = createContext({ items: [], seen: new Set(), unread: 0, refresh: () => {}, markAllSeen: () => {} });
export const useNotify = () => useContext(Ctx);

// Builds the learner's notifications from data the app already has (no push service needed yet).
async function build(uid) {
  const mine = await loadMyCourses(uid);
  const now = Date.now();
  const [live, note, subs] = await Promise.all([
    loadLive(mine.filter((c) => !c.expired).map((c) => c.course.id)),
    loadAnnouncement(),
    supabase.from('assignment_submissions')
      .select('id, status, score, feedback, graded_at, assignments(title, max_score, courses(slug, title))')
      .eq('learner_id', uid).in('status', ['graded', 'returned']).order('graded_at', { ascending: false }).limit(5)
      .then((r) => r.data || []),
  ]);
  const out = [];
  live.filter((s) => { const t = new Date(s.starts_at).getTime(); return t > now && t < now + 7 * 86400000; })
    .forEach((s) => out.push({ id: `live-${s.id}`, kind: 'live', title: `Live class: ${s.title || s.course_title}`, body: `${s.course_title} \u00B7 ${fmt(s.starts_at)}`, tab: '/live' }));
  mine.filter((m) => !m.expired && m.daysLeft !== null && m.daysLeft <= 14).forEach((m) => {
    const band = m.daysLeft <= 3 ? 3 : m.daysLeft <= 7 ? 7 : 14;
    out.push({ id: `exp-${m.course.id}-${band}`, kind: 'access', title: `Access ends in ${m.daysLeft} day${m.daysLeft === 1 ? '' : 's'}`, body: m.course.title, path: `/course.html?slug=${encodeURIComponent(m.course.slug)}`, pathTitle: PLAY ? 'Course' : 'Renew access' });
  });
  subs.forEach((s) => {
    const a = s.assignments || {};
    const slug = a.courses?.slug;
    out.push({ id: `sub-${s.id}-${s.status}`, kind: 'grade',
      title: `${s.status === 'graded' ? 'Assignment graded' : 'Assignment returned'}: ${a.title || 'Assignment'}`,
      body: [s.score != null ? `Score ${s.score}/${a.max_score || 100}` : null, s.feedback ? String(s.feedback).slice(0, 90) : null].filter(Boolean).join(' \u00B7 ') || 'Open to see feedback',
      path: slug ? `/class.html?course=${encodeURIComponent(slug)}` : '/dashboard.html', pathTitle: a.courses?.title || 'Assignment' });
  });
  if (note) out.push({ id: `ann-${note.id}`, kind: 'announcement', title: note.title, body: note.body || '', path: note.cta_path || null, pathTitle: note.title });
  scheduleAuto({ live, mine, hasSpeak: mine.some((m) => !m.expired && m.course.category_slug === 'languages') }).catch(() => {});
  return out;
}

export function NotifyProvider({ children }) {
  const { session } = useAuth();
  const uid = session?.user?.id;
  const [items, setItems] = useState([]);
  const [seen, setSeen] = useState(new Set());
  const [ready, setReady] = useState(false);
  const key = `seen_notifications_${uid}`;

  const refresh = useCallback(async () => {
    if (!uid) { setItems([]); return; }
    try { setItems(await build(uid)); } catch (e) { /* keep the old list */ }
  }, [uid]);

  useEffect(() => {
    if (!uid) { setReady(false); return undefined; }
    AsyncStorage.getItem(key).then((v) => { setSeen(new Set(v ? JSON.parse(v) : [])); setReady(true); }).catch(() => setReady(true));
    refresh();
    const t = setInterval(refresh, 180000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => { clearInterval(t); sub.remove(); };
  }, [uid, key, refresh]);

  const markAllSeen = useCallback(() => {
    const next = new Set([...seen, ...items.map((i) => i.id)]);
    if (next.size === seen.size) return;
    setSeen(next);
    AsyncStorage.setItem(key, JSON.stringify([...next].slice(-200))).catch(() => {});
  }, [seen, items, key]);

  const unread = ready ? items.filter((i) => !seen.has(i.id)).length : 0;
  return <Ctx.Provider value={{ items, seen, unread, refresh, markAllSeen }}>{children}</Ctx.Provider>;
}
