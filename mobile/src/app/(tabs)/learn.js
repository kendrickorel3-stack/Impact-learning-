import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../AuthContext';
import { BOOKS, LESSONS_PER_BOOK, MODULES_PER_BOOK, fmtPrice, loadLanguagePrograms, loadMyCourses } from '../../data';
import { PLAY } from '../../config';
import WebPage from '../../components/WebPage';
import { tintFor } from '../../components/CourseCard';
import { Bar, Button, Card, Chip, H, Pill, Segments, T } from '../../components/UI';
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

const BOOK_STATE = {
  owned: [C.green, 'YOURS'],
  expired: [C.red, 'ACCESS ENDED'],
  locked: [C.blue, 'LOCKED'],
  tutor: [C.amberDeep, 'LOCKED · TUTOR ACCESS'],
  soon: [C.soft, 'COMING SOON'],
};

// One book (level) of a language: owned books open, locked books go to that level's page.
function BookCard({ b, onOpen }) {
  const [color, label] = BOOK_STATE[b.state];
  const price = b.course ? fmtPrice(b.course.price) : null;
  return (
    <Card style={{ opacity: b.state === 'soon' ? 0.6 : 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 52, height: 52, borderRadius: R, backgroundColor: b.state === 'owned' ? C.blue : C.blueSoft, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Text style={{ fontFamily: F.display, fontSize: 20, color: b.state === 'owned' ? '#fff' : C.blueDeep }}>{b.cefr}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Pill color={color}>{label}</Pill>
          <T bold style={{ fontSize: 16, marginTop: 2 }}>{b.title}</T>
          <T soft style={{ fontSize: 12 }}>{b.book} · {MODULES_PER_BOOK} modules · {LESSONS_PER_BOOK} lessons</T>
        </View>
      </View>
      {b.state === 'owned' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
          <View style={{ flex: 1, marginRight: 10 }}><Bar pct={b.pct} /></View>
          <T soft bold style={{ fontSize: 12 }}>{b.pct}%</T>
        </View>
      )}
      {b.state === 'tutor' && <T soft style={{ fontSize: 12, marginTop: 10 }}>Locked for students{price ? ` (${price})` : ''}. You can open it free.</T>}
      {b.state !== 'soon' && (
        <Button style={{ marginTop: 12 }} kind={b.state === 'owned' || b.state === 'tutor' ? 'ghost' : b.state === 'expired' ? 'primary' : 'amber'}
          title={b.state === 'owned' ? (b.pct ? 'Continue' : 'Start') : b.state === 'tutor' ? 'Open class (tutor access)' : PLAY && price !== 'Free' ? 'View this level' : b.state === 'expired' ? 'Renew this level' : `Unlock this level · ${price}`}
          onPress={() => onOpen(b)} />
      )}
    </Card>
  );
}

function Languages({ mine, onOpen }) {
  const [list, setList] = useState(null);
  const [pick, setPick] = useState(null);
  useFocusEffect(useCallback(() => { loadLanguagePrograms(mine).then((l) => { setList(l); setPick((p) => p || l.find((x) => x.owned)?.language || l[0]?.language || null); }); }, [mine]));
  if (!list) return <View style={{ padding: 32 }}><ActivityIndicator color={C.blue} /></View>;
  if (!list.length) return <View style={{ paddingHorizontal: 16 }}><Card><T bold>Language courses are on the way</T><T soft style={{ marginTop: 6 }}>Each language will have six books, from Beginner (A1) to Proficient (C2).</T></Card></View>;
  const lang = list.find((l) => l.language === pick) || list[0];
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 }}>
        {list.map((l) => <Chip key={l.language} label={l.owned ? `${l.language} · ${l.owned}/6` : l.language} active={l.language === lang.language} onPress={() => setPick(l.language)} />)}
      </View>
      <Card bg={C.ink} style={{ marginBottom: 12 }}>
        <Text style={{ fontFamily: F.display, fontSize: 22, color: '#fff' }}>{lang.language} programme</Text>
        <Text style={{ fontFamily: F.body, fontSize: 13, color: C.mutedOnDark, marginTop: 4 }}>
          6 books · {6 * MODULES_PER_BOOK} modules · {(6 * LESSONS_PER_BOOK).toLocaleString('en-US')} lessons.{PLAY ? '' : ' Pay for one level at a time.'}
        </Text>
        <View style={{ flexDirection: 'row', marginTop: 12 }}>
          {lang.books.map((b) => (
            <View key={b.cefr} style={{ flex: 1, height: 6, marginRight: b.cefr === 'C2' ? 0 : 4, borderRadius: 3, backgroundColor: b.state === 'owned' ? C.amber : 'rgba(255,255,255,0.18)' }} />
          ))}
        </View>
      </Card>
      {lang.books.map((b) => <BookCard key={b.cefr} b={b} onOpen={onOpen} />)}
    </ScrollView>
  );
}

export default function Learn() {
  const { session } = useAuth();
  const router = useRouter();
  const [list, setList] = useState(null);
  const [seg, setSeg] = useState('courses');
  useFocusEffect(useCallback(() => { if (session) loadMyCourses(session.user.id).then(setList); }, [session]));

  const open = (m) => router.push({ pathname: '/web', params: { path: m.path, title: m.course.title } });
  const browse = () => router.push({ pathname: '/web', params: { path: '/courses.html', title: 'Courses' } });
  const head = (
    <View style={{ padding: 16, paddingTop: 18, paddingBottom: 8 }}>
      <H size={26} style={{ marginBottom: 12 }}>My learning</H>
      <Segments value={seg} onChange={setSeg} options={[['courses', 'My courses'], ['languages', 'Languages'], ['library', 'Library']]} />
    </View>
  );

  const openBook = (b) => router.push({ pathname: '/web', params: { path: b.path, title: `${b.cefr} · ${b.title}` } });
  if (seg === 'languages') return <View style={{ flex: 1 }}>{head}{list ? <Languages mine={list} onOpen={openBook} /> : <ActivityIndicator color={C.blue} />}</View>;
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
