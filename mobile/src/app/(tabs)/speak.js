import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../AuthContext';
import { loadMyCourses } from '../../data';
import { DAILY_GOAL, LANGUAGES, PERSONA, TIERS, loadSpeakStats, speakCourses } from '../../speak/data';
import { Bar, Button, Card, Chip, H, T } from '../../components/UI';
import { C, F } from '../../theme';

const FEATURES = [
  ['mic-outline', 'Talk to a friendly AI tutor in your course language'],
  ['text-outline', 'Read along with highlighted words and instant scoring'],
  ['chatbubbles-outline', 'Real-life role plays with gentle corrections'],
  ['flame-outline', 'Daily streaks and a list of words to fix'],
];

export default function Speak() {
  const { session, profile, firstName } = useAuth();
  const router = useRouter();
  const [mine, setMine] = useState(null);
  const [sel, setSel] = useState(null);
  const [stats, setStats] = useState(null);
  const [aLang, setALang] = useState('French');
  const [aLevel, setALevel] = useState('Beginner');
  const isAdmin = profile?.role === 'admin';
  const open = (path, title) => router.push({ pathname: '/web', params: { path, title } });

  useFocusEffect(useCallback(() => { if (session) loadMyCourses(session.user.id).then(setMine); }, [session]));

  const courses = useMemo(() => speakCourses(mine), [mine]);
  const active = courses[sel ?? 0] || null;
  const target = active || (isAdmin ? { course_id: '', language: aLang, level: aLevel, title: `${aLang}: ${aLevel}` } : null);

  useFocusEffect(useCallback(() => {
    if (session && target) loadSpeakStats(session.user.id, target.language).then(setStats);
  }, [session, target?.language])); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mine) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={C.blue} /></View>;

  // ---------- locked ----------
  if (!target) {
    const expired = (mine || []).find((m) => m.expired && m.course.category_slug === 'languages');
    const onlyOther = mine.length > 0 && !expired;
    return (
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <View style={{ backgroundColor: C.ink, padding: 20, borderRadius: 3, marginBottom: 14 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.amber, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <Ionicons name="lock-closed" size={24} color={C.ink} />
          </View>
          <Text style={{ fontFamily: F.display, fontSize: 24, color: C.white }}>Speak with your AI tutor</Text>
          <Text style={{ fontFamily: F.body, fontSize: 14, color: '#C9D2EA', marginTop: 6, lineHeight: 20 }}>
            {expired ? 'Your access has ended. Renew your language course to keep practising.'
              : onlyOther ? 'Speaking practice is for language courses. Enrol in a language course to unlock it.'
              : 'Included with every language course. Enrol to unlock it.'}
          </Text>
        </View>
        {FEATURES.map(([ic, t]) => (
          <Card key={t} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name={ic} size={22} color={C.blue} style={{ marginRight: 12 }} /><T style={{ flex: 1 }}>{t}</T>
          </Card>
        ))}
        <Button title={expired ? 'Renew my course' : 'See language courses'} style={{ marginTop: 8 }}
          onPress={() => open(expired ? `/course.html?slug=${encodeURIComponent(expired.course.slug)}` : '/languages.html', 'Languages')} />
      </ScrollView>
    );
  }

  // ---------- unlocked ----------
  const tier = TIERS[target.language] || 'listen';
  const persona = PERSONA[target.language] || 'your tutor';
  const params = { course_id: target.course_id || '', language: target.language, level: target.level };
  const goal = Math.min(100, Math.round(((stats?.todaySecs || 0) / DAILY_GOAL) * 100));
  const go = (p) => router.push({ pathname: p, params });

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Text style={{ fontFamily: F.display, fontSize: 22, color: C.white }}>{persona[0]}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <H size={20}>{firstName ? `Hi ${firstName}!` : 'Hi!'}</H>
          <T soft>I am {persona}, your {target.language} tutor.</T>
        </View>
      </View>

      {courses.length > 1 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {courses.map((c, i) => <Chip key={c.course_id} label={c.title} onPress={() => setSel(i)} />)}
        </View>
      )}
      {!active && isAdmin && (
        <Card bg={C.stoneSoft}>
          <T bold>Admin test mode</T>
          <T soft style={{ fontSize: 12, marginBottom: 8 }}>Pick a language and level to try the coach without enrolling.</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{LANGUAGES.map((l) => <Chip key={l} label={l === aLang ? `\u2713 ${l}` : l} onPress={() => setALang(l)} />)}</View>
          <View style={{ flexDirection: 'row' }}>{['Beginner', 'Intermediate', 'Advanced'].map((l) => <Chip key={l} label={l === aLevel ? `\u2713 ${l}` : l} onPress={() => setALevel(l)} />)}</View>
        </Card>
      )}
      {tier !== 'full' && (
        <Card bg="#FCEBD3" style={{ borderColor: C.amber }}>
          <T bold>{tier === 'beta' ? 'Speech checking is in beta for ' : 'Listen and repeat for '}{target.language}</T>
          <T soft style={{ fontSize: 12, marginTop: 2 }}>{tier === 'beta' ? 'Scores may be less exact than French, German, Chinese or Portuguese.' : 'Speech checking for this language is not available yet.'}</T>
        </Card>
      )}

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
          <T bold>Today's goal</T><T soft>{Math.round((stats?.todaySecs || 0) / 60)} of {DAILY_GOAL / 60} min</T>
        </View>
        <Bar pct={goal} color={goal >= 100 ? '#4C8C1F' : C.blue} />
        <View style={{ flexDirection: 'row', marginTop: 14 }}>
          {[['flame', `${stats?.streak ?? 0}`, 'day streak', C.amber], ['stats-chart', stats?.avg != null ? `${stats.avg}%` : '-', 'avg score', C.blue]].map(([ic, v, l, col]) => (
            <View key={l} style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name={ic} size={22} color={col} style={{ marginRight: 8 }} />
              <View><Text style={{ fontFamily: F.display, fontSize: 20, color: C.ink }}>{v}</Text><T soft style={{ fontSize: 12 }}>{l}</T></View>
            </View>
          ))}
        </View>
      </Card>

      {[['Read along', 'Say a sentence and see each word scored', 'text-outline', '/speak/readalong'], ['Conversation', `Chat with ${persona} about real situations`, 'chatbubbles-outline', '/speak/talk']].map(([t, s, ic, p]) => (
        <Pressable key={t} onPress={() => (tier === 'listen' ? null : go(p))} accessibilityRole="button" style={{ opacity: tier === 'listen' ? 0.5 : 1 }}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', padding: 16, borderLeftWidth: 4, borderLeftColor: C.blue }}>
            <Ionicons name={ic} size={28} color={C.blue} style={{ marginRight: 14 }} />
            <View style={{ flex: 1 }}><H size={18}>{t}</H><T soft style={{ fontSize: 13 }}>{s}</T></View>
            <Ionicons name="chevron-forward" size={20} color={C.soft} />
          </Card>
        </Pressable>
      ))}
      <Pressable onPress={() => go('/speak/fix')} accessibilityRole="button">
        <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="bandage-outline" size={22} color={C.red} style={{ marginRight: 12 }} />
          <T bold style={{ flex: 1 }}>Words to fix</T>
          <T soft>{stats?.fix ?? 0}</T><Ionicons name="chevron-forward" size={18} color={C.soft} style={{ marginLeft: 6 }} />
        </Card>
      </Pressable>
    </ScrollView>
  );
}
