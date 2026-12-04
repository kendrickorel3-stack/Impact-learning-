import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../AuthContext';
import { fmt, fmtPrice, loadAnnouncement, loadCatalog, loadLive, loadMyCourses, loadStats } from '../../data';
import { Bar, Button, Card, H, Pill, T } from '../../components/UI';
import CourseCard, { Rating, Thumb, tintFor } from '../../components/CourseCard';
import Skeleton from '../../components/Skeleton';
import { C, F } from '../../theme';

const DIVS = [
  ['Languages', '/languages.html', 'language-outline', '#A6472E'],
  ['Data Analytics', '/data-analytics.html', 'bar-chart-outline', '#3454D1'],
  ['Technology', '/technology.html', 'laptop-outline', '#1855D6'],
  ['Laboratory', '/laboratory.html', 'flask-outline', '#0E8A7D'],
  ['Agriculture', '/agriculture.html', 'leaf-outline', '#4C8C1F'],
];
const SOON = ['German', 'Chinese', 'Yoruba', 'Hausa', 'Igbo', 'Portuguese'];
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const coursePath = (c) => `/course.html?slug=${encodeURIComponent(c.slug)}`;

function RoleCard({ icon, title, sub, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.ink, borderRadius: 3, padding: 14, marginTop: 14 }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.amber, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
        <Ionicons name={icon} size={22} color={C.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 16, color: C.white }}>{title}</Text>
        <Text style={{ fontFamily: F.body, fontSize: 12, color: '#C9D2EA', marginTop: 2 }}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={C.amber} />
    </Pressable>
  );
}

export default function Home() {
  const { session, profile, firstName } = useAuth();
  const router = useRouter();
  const [mine, setMine] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [next, setNext] = useState(null);
  const [stats, setStats] = useState(null);
  const [note, setNote] = useState(null);
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const open = (path, title) => router.push({ pathname: '/web', params: { path, title } });

  const load = useCallback(async () => {
    if (!session) return;
    const uid = session.user.id;
    const [m, cat, n, st] = await Promise.all([loadMyCourses(uid), loadCatalog(), loadAnnouncement(), loadStats(uid)]);
    setMine(m); setCatalog(cat); setNote(n); setStats(st);
    const live = await loadLive(m.filter((c) => !c.expired).map((c) => c.course.id));
    setNext(live.find((s) => new Date(s.starts_at) > new Date()) || null);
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
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[C.blue]} />}>
      <T soft>{greet()}</T>
      <H size={26}>{firstName ? `${firstName}, what will you learn?` : 'What will you learn?'}</H>

      {profile?.role === 'admin' && <RoleCard icon="shield-checkmark-outline" title="Admin panel" sub="Courses, payments, tutors and community" onPress={() => open('/admin/dashboard.html', 'Admin')} />}
      {profile?.role === 'instructor' && <RoleCard icon="school-outline" title="Tutor studio" sub="Your courses, learners and earnings" onPress={() => open('/instructor/dashboard.html', 'Tutor studio')} />}

      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.white, borderWidth: 1, borderColor: C.stone, borderRadius: 3, marginVertical: 14, paddingHorizontal: 12, minHeight: 48 }}>
        <Ionicons name="search-outline" size={20} color={C.soft} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search courses, tutors, topics" placeholderTextColor={C.soft}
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
                  <T soft style={{ fontSize: 12, marginVertical: 4 }}>{c.instructor_name || 'IMPACT instructor'} {c.level ? ` · ${c.level}` : ''}</T>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Rating course={c} /><T bold>{fmtPrice(c.price)}</T></View>
                </View>
              </Card>
            </Pressable>
          ))}
        </>
      ) : (
        <>
          {note && (
            <Card bg={note.tone === 'amber' ? '#FCEBD3' : '#E3EBFC'} style={{ borderColor: note.tone === 'amber' ? C.amber : C.blue }}>
              <T bold style={{ fontSize: 15 }}>{note.title}</T>
              {!!note.body && <T soft style={{ marginTop: 4 }}>{note.body}</T>}
              {!!note.cta_path && <Pressable onPress={() => open(note.cta_path, note.title)} style={{ marginTop: 10 }}><Text style={{ fontFamily: F.bold, fontSize: 14, color: C.blue }}>{note.cta_label || 'Learn more'}  &rsaquo;</Text></Pressable>}
            </Card>
          )}

          {loading ? (
            <View><Skeleton h={170} style={{ marginBottom: 10 }} /><Skeleton h={14} w="60%" style={{ marginBottom: 8 }} /><Skeleton h={14} w="40%" /></View>
          ) : active ? (
            <>
              <Card bg={C.blue} style={{ padding: 16 }}>
                <T style={{ color: '#DCE6FF', fontSize: 12 }}>Continue learning</T>
                <T bold style={{ color: C.white, fontSize: 18, marginVertical: 4 }}>{active.course.title}</T>
                <View style={{ marginVertical: 12 }}><Bar pct={active.pct} color={C.white} track="#5B82E6" /></View>
                <Button kind="amber" title={active.cta === 'Start' ? 'Start learning' : 'Resume'} onPress={() => open(active.path, active.course.title)} />
              </Card>
              {active.daysLeft !== null && <Card><T bold>Access: {active.daysLeft} day{active.daysLeft === 1 ? '' : 's'} left</T><T soft style={{ fontSize: 12 }}>{active.course.title}</T></Card>}
            </>
          ) : featured ? (
            <Card style={{ padding: 0, overflow: 'hidden', borderTopWidth: 3, borderTopColor: tintFor(featured.category_slug) }}>
              <Thumb course={featured} height={150} />
              <View style={{ padding: 14 }}>
                <Pill color={C.amber}>FEATURED</Pill>
                <H size={20} style={{ marginVertical: 4 }}>{featured.title}</H>
                {!!featured.summary && <T soft numberOfLines={2}>{featured.summary}</T>}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginVertical: 10 }}><Rating course={featured} /><T bold style={{ fontSize: 16 }}>{fmtPrice(featured.price)}</T></View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}><Button kind="ghost" title="Preview" onPress={() => open(coursePath(featured), featured.title)} /></View>
                  <View style={{ flex: 1 }}><Button title="Enrol" onPress={() => open(coursePath(featured), featured.title)} /></View>
                </View>
              </View>
            </Card>
          ) : (
            <Card><T bold>New courses are on the way</T><T soft style={{ marginTop: 4 }}>Check back soon, or browse the divisions below.</T></Card>
          )}

          {stats && (stats.courses > 0 || stats.lessons > 0 || stats.certs > 0) && (
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              {[['Courses', stats.courses], ['Lessons done', stats.lessons], ['Certificates', stats.certs]].map(([l, v]) => (
                <View key={l} style={{ flex: 1, backgroundColor: C.white, borderWidth: 1, borderColor: C.stone, borderRadius: 3, padding: 12 }}>
                  <Text style={{ fontFamily: F.display, fontSize: 24, color: C.ink }}>{v}</Text>
                  <T soft style={{ fontSize: 12 }}>{l}</T>
                </View>
              ))}
            </View>
          )}

          {next && <Card><Pill color={C.red}>NEXT LIVE CLASS</Pill><T bold style={{ fontSize: 16, marginTop: 4 }}>{next.title}</T><T soft style={{ fontSize: 12 }}>{fmt(next.starts_at)} &middot; {next.course_title}</T></Card>}

          {!!catalog?.length && (
            <>
              <H size={18} style={{ marginTop: 12, marginBottom: 10 }}>Popular courses</H>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16 }}>
                {catalog.map((c) => <CourseCard key={c.id} course={c} onPress={() => open(coursePath(c), c.title)} />)}
              </ScrollView>
            </>
          )}

          <H size={18} style={{ marginTop: 18, marginBottom: 10 }}>Browse by division</H>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            {DIVS.map(([l, p, icon, col]) => (
              <Pressable key={l} onPress={() => open(p, l)} style={{ width: '48.5%', backgroundColor: C.white, borderWidth: 1, borderColor: C.stone, borderTopWidth: 3, borderTopColor: col, borderRadius: 3, padding: 14, marginBottom: 10 }}>
                <Ionicons name={icon} size={24} color={col} />
                <T bold style={{ marginTop: 8 }}>{l}</T>
              </Pressable>
            ))}
          </View>

          <H size={18} style={{ marginTop: 10, marginBottom: 4 }}>Languages coming soon</H>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
            {SOON.map((l) => <View key={l} style={{ borderWidth: 1, borderColor: C.stone, borderStyle: 'dashed', borderRadius: 3, paddingVertical: 8, paddingHorizontal: 12, marginRight: 8, marginBottom: 8 }}><T soft>{l}</T></View>)}
          </View>
        </>
      )}
    </ScrollView>
  );
}
