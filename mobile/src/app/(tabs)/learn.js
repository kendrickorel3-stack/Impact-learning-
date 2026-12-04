import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../AuthContext';
import { loadMyCourses } from '../../data';
import WebPage from '../../components/WebPage';
import { tintFor } from '../../components/CourseCard';
import { Bar, Button, Card, H, Pill, Segments, T } from '../../components/UI';
import { C, F, R } from '../../theme';

function flagFor(m) {
  if (m.expired) return [C.red, 'ACCESS ENDED'];
  if (m.daysLeft !== null) return [m.daysLeft <= 14 ? C.amberDeep : C.blue, `${m.daysLeft} DAY${m.daysLeft === 1 ? '' : 'S'} LEFT`];
  if (!m.done) return ['#2E6B12', 'NEW'];
  return null;
}

function CourseRow({ m, onOpen }) {
  const flag = flagFor(m);
  const meta = [m.course.instructor_name || 'IMPACT instructor', m.total ? `${m.done} of ${m.total} lessons` : m.course.level].filter(Boolean).join(' · ');
  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', padding: 14 }}>
        <View style={{ width: 64, height: 64, borderRadius: R, backgroundColor: tintFor(m.course.category_slug), alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Text style={{ fontFamily: F.display, fontSize: 30, color: 'rgba(255,255,255,0.92)' }}>{(m.course.title || '?')[0]}</Text>
        </View>
        <View style={{ flex: 1 }}>
          {flag && <Pill color={flag[0]}>{flag[1]}</Pill>}
          <T bold style={{ fontSize: 16, marginVertical: 2 }}>{m.course.title}</T>
          <T soft style={{ fontSize: 12 }}>{meta}</T>
        </View>
      </View>
      <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}>
        {!m.expired && (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <View style={{ flex: 1, marginRight: 10 }}><Bar pct={m.pct} /></View>
            <T soft bold style={{ fontSize: 12 }}>{m.pct}%</T>
          </View>
        )}
        <Button kind={m.expired ? 'primary' : 'ghost'} title={m.cta} onPress={onOpen} />
      </View>
    </Card>
  );
}

export default function Learn() {
  const { session } = useAuth();
  const router = useRouter();
  const [list, setList] = useState(null);
  const [seg, setSeg] = useState('courses');
  useFocusEffect(useCallback(() => { if (session) loadMyCourses(session.user.id).then(setList); }, [session]));

  const open = (m) => router.push({ pathname: '/web', params: { path: m.path, title: m.course.title } });
  const browse = () => router.push({ pathname: '/web', params: { path: '/learning-hub.html', title: 'Courses' } });
  const head = (
    <View style={{ padding: 16, paddingTop: 18, paddingBottom: 8 }}>
      <H size={26} style={{ marginBottom: 12 }}>My learning</H>
      <Segments value={seg} onChange={setSeg} options={[['courses', 'My courses'], ['library', 'Library']]} />
    </View>
  );

  if (seg === 'library') return <View style={{ flex: 1 }}>{head}<WebPage path="/library.html" /></View>;
  if (!list) return <View style={{ flex: 1 }}>{head}<View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={C.blue} /></View></View>;

  return (
    <FlatList data={list} keyExtractor={(m) => m.course.id} ListHeaderComponent={head}
      contentContainerStyle={{ paddingBottom: 24 }}
      ListEmptyComponent={<View style={{ paddingHorizontal: 16 }}><Card><T bold>You have not enrolled yet</T><T soft style={{ marginVertical: 6 }}>Pick a course to get started.</T><Button title="Browse courses" onPress={browse} /></Card></View>}
      ListFooterComponent={list.length ? <View style={{ paddingHorizontal: 16 }}><Button title="Browse more courses" onPress={browse} /></View> : null}
      renderItem={({ item: m }) => <View style={{ paddingHorizontal: 16 }}><CourseRow m={m} onOpen={() => open(m)} /></View>} />
  );
}
