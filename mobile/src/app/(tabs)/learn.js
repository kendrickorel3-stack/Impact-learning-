import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../AuthContext';
import { loadMyCourses } from '../../data';
import WebPage from '../../components/WebPage';
import { Bar, Button, Card, H, Pill, T } from '../../components/UI';
import { C, F } from '../../theme';

export default function Learn() {
  const { session } = useAuth();
  const router = useRouter();
  const [list, setList] = useState(null);
  const [seg, setSeg] = useState('courses');
  useFocusEffect(useCallback(() => { if (session) loadMyCourses(session.user.id).then(setList); }, [session]));

  const open = (m) => router.push({ pathname: '/web', params: { path: m.path, title: m.course.title } });
  const tabs = (
    <View style={{ flexDirection: 'row', backgroundColor: C.stoneSoft, borderRadius: 3, padding: 4, margin: 16, marginBottom: 8 }}>
      {[['courses', 'My courses'], ['library', 'Library']].map(([k, l]) => (
        <Pressable key={k} onPress={() => setSeg(k)} accessibilityRole="tab" accessibilityState={{ selected: seg === k }}
          style={{ flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 2, backgroundColor: seg === k ? C.white : 'transparent' }}>
          <Text style={{ fontFamily: seg === k ? F.bold : F.semi, fontSize: 14, color: seg === k ? C.blue : C.soft }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );

  if (seg === 'library') return <View style={{ flex: 1 }}>{tabs}<WebPage path="/library.html" /></View>;
  if (!list) return <View style={{ flex: 1 }}>{tabs}<View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={C.blue} /></View></View>;

  return (
    <View style={{ flex: 1 }}>
      {tabs}
      <FlatList data={list} keyExtractor={(m) => m.course.id} contentContainerStyle={{ padding: 16, paddingTop: 8 }}
        ListEmptyComponent={<Card><T bold>You have not enrolled yet</T><View style={{ height: 8 }} />
          <Button title="Browse courses" onPress={() => router.push({ pathname: '/web', params: { path: '/learning-hub.html', title: 'Courses' } })} /></Card>}
        renderItem={({ item: m }) => (
          <Card>
            {m.expired ? <Pill color={C.red}>ACCESS ENDED</Pill> : m.daysLeft !== null ? <Pill color={m.daysLeft <= 14 ? C.amber : C.blue}>{m.daysLeft} DAYS LEFT</Pill> : null}
            <T bold style={{ fontSize: 16, marginVertical: 4 }}>{m.course.title}</T>
            <T soft style={{ fontSize: 12, marginBottom: 8 }}>{m.course.instructor_name || 'IMPACT instructor'}{m.course.level ? ` \u00B7 ${m.course.level}` : ''}</T>
            {!m.expired && <><Bar pct={m.pct} /><T soft style={{ fontSize: 12, marginVertical: 6 }}>{m.pct}% complete</T></>}
            <Button kind={m.expired ? 'primary' : 'ghost'} title={m.cta} onPress={() => open(m)} />
          </Card>
        )} />
    </View>
  );
}
