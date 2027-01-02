import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../AuthContext';
import { fmtPrice, loadAnnouncement, loadCatalog, loadLive, loadMyCourses } from '../../data';
import { PLAY } from '../../config';
import { loadSpeakStats, speakCourses, DAILY_GOAL } from '../../speak/data';
import { Bar, Button, Card, DateBlock, H, Pill, SectionHead, T } from '../../components/UI';
import CourseCard, { Rating, Thumb } from '../../components/CourseCard';
import Skeleton from '../../components/Skeleton';
import { C, F, R } from '../../theme';

const DIVS = [
  ['Languages', '/languages.html', '#A6472E'],
  ['Data Analytics', '/data-analytics.html', '#3454D1'],
  ['Technology', '/technology.html', '#1855D6'],
  ['Laboratory', '/laboratory.html', '#0E8A7D'],
  ['Agriculture', '/agriculture.html', '#4C8C1F'],
];
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const coursePath = (c) => `/course.html?slug=${encodeURIComponent(c.slug)}`;
const timeOf = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true });

function RoleCard({ icon, title, sub, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.ink, borderRadius: R, padding: 14, marginTop: 14 }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.amber, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
        <Ionicons name={icon} size={22} color={C.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 16, color: C.white }}>{title}</Text>
        <Text style={{ fontFamily: F.body, fontSize: 12, color: C.mutedOnDark, marginTop: 2 }}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={C.amber} />
    </Pressable>
  );
}

function StreakStrip({ stats, onPress }) {
  const mins = Math.round((stats.todaySecs || 0) / 60), goal = DAILY_GOAL / 60;
  const sub = mins >= goal ? `Goal done today · ${mins} min` : `${mins} of ${goal} min today · keep it going`;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${stats.streak} day speaking streak. ${sub}`}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.amberSoft, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Ionicons name="flame" size={20} color={C.amberDeep} />
        </View>
        <View style={{ flex: 1 }}>
          <T bold style={{ fontSize: 15 }}>{stats.streak ? `${stats.streak}-day speaking streak` : 'Start a speaking streak'}</T>
          <T soft style={{ fontSize: 12, marginTop: 2 }}>{sub}</T>
        </View>
        <View style={{ flexDirection: 'row', gap: 3 }}>
          {(stats.week || []).map((d) => <View key={d.key} style={{ width: 6, height: 22, borderRadius: 2, backgroundColor: d.done ? C.amber : C.stoneSoft }} />)}
        </View>
      </Card>
    </Pressable>
  );
}

export default function Home() {
  const { session, profile, firstName } = useAuth();
  const router = useRouter();
  const [mine, setMine] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [next, setNext] = useState(null);
  const [speak, setSpeak] = useState(null);
  const [note, setNote] = useState(null);
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const open = (path, title) => router.push({ pathname: '/web', params: { path, title } });

  const load = useCallback(async () => {
    if (!session) return;
    const uid = session.user.id;
    const [m, cat, n, live] = await Promise.all([loadMyCourses(uid), loadCatalog(), loadAnnouncement(), loadLive()]);
    setMine(m); setCatalog(cat); setNote(n);
    // my_live_classes() returns scheduled_at (not starts_at).
    const now = Date.now();
    setNext(live.filter((s) => s.status === 'live' || (s.status === 'scheduled' && s.scheduled_at && new Date(s.scheduled_at).getTime() > now))
      .sort((a, b) => (a.status === 'live' ? -1 : b.status === 'live' ? 1 : new Date(a.scheduled_at) - new Date(b.scheduled_at)))[0] || null);
    const sc = speakCourses(m)[0];
    setSpeak(sc ? await loadSpeakStats(uid, sc.language) : null);
  }, [session]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const active = (mine || []).find((c) => !c.expired);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return null;
    return (catalog || []).filter((c) => `${c.title} ${c.summary || ''} ${c.instructor_name || ''} ${c.category_slug || ''}`.toLowerCase().includes(s));
  }, [q, catalog]);
  const featured = (catalog || [])[0];
  const loading = mine === null || catalog === null;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 18, paddingBottom: 32 }} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[C.blue]} />}>
      <T soft>{greet()}</T>
      <H size={26}>{firstName ? `${firstName}, what will you learn today?` : 'What will you learn today?'}</H>

      {profile?.role === 'admin' && <RoleCard icon="shield-checkmark-outline" title="Admin panel" sub="Courses, payments, tutors and community" onPress={() => open('/admin/dashboard.html', 'Admin')} />}
      {profile?.role === 'instructor' && <RoleCard icon="school-outline" title="Tutor studio" sub="Your courses, learners and earnings" onPress={() => open('/instructor/dashboard.html', 'Tutor studio')} />}

      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.white, borderWidth: 1, borderColor: C.stone, borderRadius: R, marginVertical: 14, paddingHorizontal: 12, minHeight: 48 }}>
        <Ionicons name="search-outline" size={20} color={C.soft} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search courses, tutors, topics" placeholderTextColor={C.soft} accessibilityLabel="Search courses"
          style={{ flex: 1, marginLeft: 8, fontFamily: F.body, fontSize: 15, color: C.ink }} returnKeyType="search" />
        {!!q && <Pressable onPress={() => setQ('')} accessibilityLabel="Clear search" hitSlop={10}><Ionicons name="close-circle" size={20} color={C.soft} /></Pressable>}
      </View>

      {results ? (
        <>
          <T soft style={{ marginBottom: 8 }}>{results.length} result{results.length === 1 ? '' : 's'}</T>
          {results.length === 0 && <Card><T>No courses match "{q.trim()}". Try another word.</T></Card>}
          {results.map((c) => (
            <Pressable key={c.id} onPress={() => open(coursePath(c), c.title)}>
              <Card style={{ padding: 0, overflow: 'hidden' }}>
                <Thumb course={c} height={120} />
                <View style={{ padding: 12 }}>
                  <T bold style={{ fontSize: 16 }}>{c.title}</T>
                  <T soft style={{ fontSize: 12, marginVertical: 4 }}>{c.instructor_name || 'IMPACT instructor'}{c.level ? ` · ${c.level}` : ''}</T>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Rating course={c} /><T bold>{fmtPrice(c.price)}</T></View>
                </View>
              </Card>
            </Pressable>
          ))}
        </>
      ) : (
        <>
          {note && (
            <Card bg={note.tone === 'amber' ? C.amberSoft : C.blueSoft} style={{ borderColor: note.tone === 'amber' ? C.amber : C.blue }}>
              <T bold style={{ fontSize: 15 }}>{note.title}</T>
              {!!note.body && <T soft style={{ marginTop: 4 }}>{note.body}</T>}
              {!!note.cta_path && <Pressable onPress={() => open(note.cta_path, note.title)} style={{ marginTop: 10 }}><Text style={{ fontFamily: F.bold, fontSize: 14, color: C.blue }}>{note.cta_label || 'Learn more'}  &rsaquo;</Text></Pressable>}
            </Card>
          )}

          {loading ? (
            <View style={{ marginBottom: 12 }}><Skeleton h={170} style={{ marginBottom: 10 }} /><Skeleton h={14} w="60%" style={{ marginBottom: 8 }} /><Skeleton h={14} w="40%" /></View>
          ) : active ? (
            <View style={{ backgroundColor: C.blue, borderRadius: R, padding: 16, marginBottom: 12 }}>
              <Text style={{ fontFamily: F.semi, fontSize: 12, letterSpacing: 0.4, color: C.blueOnDark }}>CONTINUE LEARNING</Text>
              <Text style={{ fontFamily: F.bold, fontSize: 18, color: C.white, marginTop: 4 }}>{active.course.title}</Text>
              <Text style={{ fontFamily: F.body, fontSize: 12, color: C.blueOnDark, marginTop: 2 }}>
                {active.total ? `${active.done} of ${active.total} lessons` : 'Class hub'}{active.daysLeft !== null ? ` · ${active.daysLeft} day${active.daysLeft === 1 ? '' : 's'} of access left` : ''}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 14 }}>
                <View style={{ flex: 1, marginRight: 10 }}><Bar pct={active.pct} color={C.white} track="rgba(255,255,255,0.3)" /></View>
                <Text style={{ fontFamily: F.bold, fontSize: 12, color: C.white }}>{active.pct}%</Text>
              </View>
              <Button kind="amber" icon="play" title={active.cta === 'Start' ? 'Start learning' : 'Resume lesson'} onPress={() => open(active.path, active.course.title)} />
            </View>
          ) : featured ? (
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              <Thumb course={featured} height={150} />
              <View style={{ padding: 14 }}>
                <Pill color={C.amberDeep}>FEATURED</Pill>
                <H size={20} style={{ marginVertical: 4 }}>{featured.title}</H>
                {!!featured.summary && <T soft numberOfLines={2}>{featured.summary}</T>}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginVertical: 10 }}><Rating course={featured} /><T bold style={{ fontSize: 16 }}>{fmtPrice(featured.price)}</T></View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}><Button kind="ghost" title="Preview" onPress={() => open(coursePath(featured), featured.title)} /></View>
                  <View style={{ flex: 1 }}><Button title={PLAY && Number(featured.price) > 0 ? 'View course' : 'Enrol'} onPress={() => open(coursePath(featured), featured.title)} /></View>
                </View>
              </View>
            </Card>
          ) : (
            <Card><T bold>New courses are on the way</T><T soft style={{ marginTop: 4 }}>Check back soon, or browse the divisions below.</T></Card>
          )}

          {speak && <StreakStrip stats={speak} onPress={() => router.push('/speak')} />}

          {next && (
            <Pressable onPress={() => router.push('/live')} accessibilityRole="button">
              <Card style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }}>
                {next.scheduled_at ? <DateBlock iso={next.scheduled_at} /> : null}
                <View style={{ flex: 1 }}>
                  <Pill color={next.status === 'live' ? C.green : C.red}>{next.status === 'live' ? 'HAPPENING NOW' : `NEXT LIVE CLASS · ${timeOf(next.scheduled_at)}`}</Pill>
                  <T bold style={{ fontSize: 15, marginTop: 2 }}>{next.title}</T>
                  {!!next.course_title && <T soft style={{ fontSize: 12 }}>{next.course_title}</T>}
                </View>
                <Ionicons name="chevron-forward" size={18} color={C.soft} />
              </Card>
            </Pressable>
          )}

          {!!catalog?.length && (
            <>
              <SectionHead title="Popular courses" action="See all" onAction={() => open('/courses.html', 'Courses')} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16 }}>
                {catalog.map((c) => <CourseCard key={c.id} course={c} width={210} onPress={() => open(coursePath(c), c.title)} />)}
              </ScrollView>
            </>
          )}

          <SectionHead title="Browse by division" style={{ marginTop: 18 }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            {DIVS.map(([l, p, col]) => (
              <Pressable key={l} onPress={() => open(p, l)} accessibilityRole="button"
                style={{ width: '48.5%', flexDirection: 'row', alignItems: 'center', minHeight: 56, backgroundColor: C.white, borderWidth: 1, borderColor: C.stone, borderRadius: R, paddingHorizontal: 12, marginBottom: 10 }}>
                <View style={{ width: 10, height: 28, borderRadius: 2, backgroundColor: col, marginRight: 10 }} />
                <T bold>{l}</T>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}
