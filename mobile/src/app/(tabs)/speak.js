import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../AuthContext';
import { loadMyCourses } from '../../data';
import { PLAY } from '../../config';
import { DAILY_GOAL, LANGUAGES, PERSONA, TIERS, loadSpeakStats, speakCourses } from '../../speak/data';
import { Button, Card, Chip, H, Ring, SectionHead, T } from '../../components/UI';
import { C, F, R } from '../../theme';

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
        <View style={{ backgroundColor: C.ink, padding: 20, borderRadius: R, marginBottom: 14 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.amber, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <Ionicons name="lock-closed" size={24} color={C.ink} />
          </View>
          <Text style={{ fontFamily: F.display, fontSize: 24, color: C.white }}>Speak with your AI tutor</Text>
          <Text style={{ fontFamily: F.body, fontSize: 14, color: C.mutedOnDark, marginTop: 6, lineHeight: 20 }}>
            {expired ? (PLAY ? 'Your access to your language course has ended.' : 'Your access has ended. Renew your language course to keep practising.')
              : PLAY ? 'Speaking practice is included with every language course on your account.'
              : onlyOther ? 'Speaking practice is for language courses. Enrol in a language course to unlock it.'
              : 'Included with every language course. Enrol to unlock it.'}
          </Text>
        </View>
        {FEATURES.map(([ic, t]) => (
          <Card key={t} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name={ic} size={22} color={C.blue} style={{ marginRight: 12 }} /><T style={{ flex: 1 }}>{t}</T>
          </Card>
        ))}
        <Button title={expired && !PLAY ? 'Renew my course' : 'See language courses'} style={{ marginTop: 8 }}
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

  const mins = Math.round((stats?.todaySecs || 0) / 60), goalMin = DAILY_GOAL / 60, left = Math.max(0, goalMin - mins);
  const locked = tier === 'listen';
  const MODES = [
    ['Read along', 'Say a sentence, see each word scored', 'Aa', C.blueSoft, C.blue, () => go('/speak/readalong'), locked],
    ['Conversation', `Chat with ${persona} about real situations`, '\u201C\u201D', C.tealSoft, C.teal, () => go('/speak/talk'), locked],
    ['Words to fix', `${stats?.fix ?? 0} word${stats?.fix === 1 ? '' : 's'} that need another try`, '!', C.redSoft, C.red, () => go('/speak/fix'), false],
  ];

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 18, paddingBottom: 32 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Text style={{ fontFamily: F.display, fontSize: 22, color: C.white }}>{persona[0]}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <H size={22}>{firstName ? `Hi ${firstName}!` : 'Hi!'}</H>
          <T soft>I am {persona}, your {target.language} tutor.</T>
        </View>
      </View>

      {courses.length > 1 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {courses.map((c, i) => <Chip key={c.course_id} label={c.title} active={(sel ?? 0) === i} onPress={() => setSel(i)} />)}
        </View>
      )}
      {!active && isAdmin && (
        <Card bg={C.stoneSoft}>
          <T bold>Admin test mode</T>
          <T soft style={{ fontSize: 12, marginBottom: 8 }}>Pick a language and level to try the coach without enrolling.</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{LANGUAGES.map((l) => <Chip key={l} label={l} active={l === aLang} onPress={() => setALang(l)} />)}</View>
          <View style={{ flexDirection: 'row' }}>{['Beginner', 'Intermediate', 'Advanced'].map((l) => <Chip key={l} label={l} active={l === aLevel} onPress={() => setALevel(l)} />)}</View>
        </Card>
      )}
      {tier !== 'full' && (
        <Card bg={C.amberSoft} style={{ borderColor: C.amber }}>
          <T bold>{tier === 'beta' ? 'Speech checking is in beta for ' : 'Listen and repeat for '}{target.language}</T>
          <T soft style={{ fontSize: 12, marginTop: 2 }}>{tier === 'beta' ? 'Scores may be less exact than French, German, Chinese or Portuguese.' : 'Speech checking for this language is not available yet.'}</T>
        </Card>
      )}

      <View style={{ backgroundColor: C.ink, borderRadius: R, padding: 18, marginBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ring pct={goal}>
            <Text style={{ fontFamily: F.display, fontSize: 22, color: C.white }}>{mins}</Text>
            <Text style={{ fontFamily: F.body, fontSize: 11, color: C.mutedOnDark }}>of {goalMin} min</Text>
          </Ring>
          <View style={{ flex: 1, marginLeft: 16 }}>
            <Text style={{ fontFamily: F.bold, fontSize: 12, letterSpacing: 0.4, color: C.amber }}>TODAY'S GOAL</Text>
            <Text style={{ fontFamily: F.semi, fontSize: 15, color: C.white, marginTop: 4, marginBottom: 10 }}>
              {left ? `${left} more minute${left === 1 ? '' : 's'} to keep your streak` : 'Goal reached. Well done!'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={`Practised ${(stats?.week || []).filter((d) => d.done).length} of the last 7 days`}>
              {(stats?.week || []).map((d) => (
                <View key={d.key} style={{ alignItems: 'center' }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: C.amber, backgroundColor: d.done ? C.amber : 'transparent' }} />
                  <Text style={{ fontFamily: F.body, fontSize: 10, color: C.mutedOnDark, marginTop: 4 }}>{d.label}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
        {!locked && <Button kind="amber" icon="mic" title="Start today's practice" onPress={() => go('/speak/readalong')} style={{ marginTop: 16, minHeight: 52 }} />}
      </View>

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
        {[[`${stats?.streak ?? 0}`, 'day streak', C.ink], [stats?.avg != null ? `${stats.avg}%` : '-', 'avg score', C.ink], [`${stats?.fix ?? 0}`, 'words to fix', C.red]].map(([v, l, col]) => (
          <View key={l} style={{ flex: 1, backgroundColor: C.white, borderWidth: 1, borderColor: C.stone, borderRadius: R, padding: 12 }}>
            <Text style={{ fontFamily: F.display, fontSize: 22, color: col }}>{v}</Text>
            <T soft style={{ fontSize: 12 }}>{l}</T>
          </View>
        ))}
      </View>

      <SectionHead title="Practice modes" />
      {MODES.map(([t, sub, glyph, bg, fg, onPress, off]) => (
        <Pressable key={t} onPress={off ? undefined : onPress} accessibilityRole="button" accessibilityState={{ disabled: off }} style={{ opacity: off ? 0.5 : 1 }}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', minHeight: 64 }}>
            <View style={{ width: 44, height: 44, borderRadius: R, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
              <Text style={{ fontFamily: F.display, fontSize: 18, color: fg }}>{glyph}</Text>
            </View>
            <View style={{ flex: 1 }}><T bold style={{ fontSize: 16 }}>{t}</T><T soft style={{ fontSize: 13, marginTop: 2 }}>{sub}</T></View>
            <Ionicons name="chevron-forward" size={18} color={C.soft} />
          </Card>
        </Pressable>
      ))}
    </ScrollView>
  );
}
