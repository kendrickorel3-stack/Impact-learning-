import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { supabase } from '../../supabase';
import { useAuth } from '../../AuthContext';
import { coach } from '../../speak/api';
import { useClip } from '../../speak/audio';
import { Card, H, T } from '../../components/UI';
import { C } from '../../theme';

export default function Fix() {
  const { course_id, language, level } = useLocalSearchParams();
  const { session } = useAuth();
  const base = useMemo(() => (course_id ? { course_id } : { language, level }), [course_id, language, level]);
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState(null);
  const clip = useClip();

  useFocusEffect(useCallback(() => {
    if (!session) return;
    supabase.from('speaking_mistakes').select('word, misses').eq('learner_id', session.user.id).eq('language', language).eq('mastered', false)
      .order('misses', { ascending: false }).limit(60).then(({ data }) => setRows(data || []));
  }, [session, language]));

  async function listen(word) {
    try { setErr(null); const r = await coach({ action: 'listen', ...base, text: word, speed: 'slow' }); await clip.play(r.url); }
    catch (e) { setErr(e.message); }
  }
  async function gotIt(word) {
    setRows((cur) => cur.filter((r) => r.word !== word));
    await supabase.from('speaking_mistakes').update({ mastered: true }).eq('learner_id', session.user.id).eq('language', language).eq('word', word);
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Words to fix', headerTintColor: C.ink, headerStyle: { backgroundColor: C.white } }} />
      {!rows ? <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={C.blue} /></View> : (
        <FlatList data={rows} keyExtractor={(r) => r.word} contentContainerStyle={{ padding: 16 }}
          ListHeaderComponent={<T soft style={{ marginBottom: 10 }}>Words you missed while speaking. Listen, say them out loud, then tap the tick when you know them.{err ? `\n${err}` : ''}</T>}
          ListEmptyComponent={<Card><H size={18}>Nothing to fix</H><T soft style={{ marginTop: 4 }}>Words you struggle with will appear here after you practise.</T></Card>}
          renderItem={({ item }) => (
            <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}><H size={20}>{item.word}</H><T soft style={{ fontSize: 12 }}>missed {item.misses} time{item.misses === 1 ? '' : 's'}</T></View>
              <Pressable onPress={() => listen(item.word)} hitSlop={10} accessibilityLabel={`Listen to ${item.word}`} style={{ padding: 8 }}><Ionicons name="volume-high-outline" size={24} color={C.blue} /></Pressable>
              <Pressable onPress={() => gotIt(item.word)} hitSlop={10} accessibilityLabel={`I know ${item.word}`} style={{ padding: 8 }}><Ionicons name="checkmark-circle-outline" size={26} color="#4C8C1F" /></Pressable>
            </Card>
          )} />
      )}
    </>
  );
}
