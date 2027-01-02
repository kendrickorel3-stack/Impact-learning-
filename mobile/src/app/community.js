import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { supabase } from '../supabase';
import { useAuth } from '../AuthContext';
import { loadMyCourses } from '../data';
import { Button, Card, Chip, H, T } from '../components/UI';
import { loadBlocks, unblock } from '../blocks';
import { C, F } from '../theme';

export const ago = (iso) => {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60); if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24); if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};
export const Avatar = ({ person, size = 34 }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: person?.role === 'instructor' ? '#0E8A7D' : person?.role === 'admin' ? C.red : C.blue, alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
    <Text style={{ color: C.white, fontFamily: F.bold, fontSize: size * 0.4 }}>{(person?.full_name || 'M')[0].toUpperCase()}</Text>
  </View>
);

const FILTERS = [['all', 'All'], ['question', 'Questions'], ['announcement', 'Announcements']];

export default function Community() {
  const { session, profile } = useAuth();
  const router = useRouter();
  const [courses, setCourses] = useState(null);
  const [cid, setCid] = useState(null);
  const [filter, setFilter] = useState('all');
  const [posts, setPosts] = useState(null);
  const [people, setPeople] = useState(new Map());
  const [blocked, setBlocked] = useState(new Set());
  const [counts, setCounts] = useState({ replies: {}, likes: {} });
  const [refreshing, setRefreshing] = useState(false);
  const [compose, setCompose] = useState(false);
  const [form, setForm] = useState({ kind: 'discussion', title: '', body: '' });
  const [posting, setPosting] = useState(false);
  const [err, setErr] = useState(null);
  const staff = profile?.role === 'admin' || profile?.role === 'instructor';

  useEffect(() => {
    if (!session) return;
    loadMyCourses(session.user.id).then((l) => {
      const ok = l.filter((m) => !m.expired).map((m) => ({ id: m.course.id, title: m.course.title }));
      setCourses(ok); setCid((c) => c || ok[0]?.id || null);
    });
  }, [session]);

  const load = useCallback(async () => {
    if (!cid) { setPosts([]); return; }
    let q = supabase.from('course_posts').select('*').eq('course_id', cid).neq('kind', 'staff')
      .order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(40);
    if (filter !== 'all') q = q.eq('kind', filter);
    const [{ data: rows }, { data: ppl }, blocks] = await Promise.all([q, supabase.rpc('course_people', { cid }), loadBlocks()]);
    setBlocked(blocks);
    const list = (rows || []).filter((p) => !blocks.has(p.author_id));
    setPeople(new Map((ppl || []).map((p) => [p.id, p])));
    const ids = list.map((p) => p.id);
    const reps = {}, likes = {};
    if (ids.length) {
      const [r, l] = await Promise.all([
        supabase.from('course_replies').select('post_id').in('post_id', ids),
        supabase.from('course_post_likes').select('post_id').in('post_id', ids),
      ]);
      (r.data || []).forEach((x) => { reps[x.post_id] = (reps[x.post_id] || 0) + 1; });
      (l.data || []).forEach((x) => { likes[x.post_id] = (likes[x.post_id] || 0) + 1; });
    }
    setCounts({ replies: reps, likes }); setPosts(list);
  }, [cid, filter]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function submit() {
    const body = form.body.trim(), title = form.title.trim();
    if (!body) return setErr('Write something first.');
    if (form.kind !== 'discussion' && !title) return setErr('Add a short title.');
    setPosting(true); setErr(null);
    const { error } = await supabase.from('course_posts').insert({ course_id: cid, kind: form.kind, title: form.kind === 'discussion' ? null : title, body });
    setPosting(false);
    if (error) return setErr('Could not post. Please try again.');
    setCompose(false); setForm({ kind: 'discussion', title: '', body: '' }); load();
  }

  const blockedHere = [...blocked].filter((id) => people.has(id));
  const header = <Stack.Screen options={{ headerShown: true, title: 'Community', headerTintColor: C.ink, headerStyle: { backgroundColor: C.white } }} />;
  if (!courses) return <>{header}<View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={C.blue} /></View></>;
  if (!courses.length) return <>{header}<ScrollView contentContainerStyle={{ padding: 16 }}><Card><H size={18}>Join a course first</H><T soft style={{ marginTop: 4 }}>Each course has its own community with classmates and tutors.</T></Card></ScrollView></>;

  return (
    <>
      {header}
      <View style={{ flex: 1 }}>
        <FlatList data={posts || []} keyExtractor={(p) => p.id} contentContainerStyle={{ padding: 16, paddingBottom: 90 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} colors={[C.blue]} />}
          ListHeaderComponent={
            <View>
              {courses.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>{courses.map((c) => <Chip key={c.id} label={c.id === cid ? `\u2713 ${c.title}` : c.title} onPress={() => { setCid(c.id); setPosts(null); }} />)}</ScrollView>}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{FILTERS.map(([k, l]) => <Chip key={k} label={k === filter ? `\u2713 ${l}` : l} onPress={() => setFilter(k)} />)}</View>
              {posts === null && <ActivityIndicator color={C.blue} style={{ marginTop: 20 }} />}
            </View>}
          ListFooterComponent={blockedHere.length ? (
            <View style={{ marginTop: 8 }}>
              <T soft style={{ fontSize: 12, marginBottom: 6 }}>People you have blocked</T>
              {blockedHere.map((id) => (
                <View key={id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 }}>
                  <T>{people.get(id).full_name || 'Member'}</T>
                  <Pressable onPress={async () => { if (await unblock(session.user.id, id)) load(); }} hitSlop={10} accessibilityRole="button"><Text style={{ fontFamily: F.bold, fontSize: 13, color: C.blue }}>Unblock</Text></Pressable>
                </View>
              ))}
            </View>) : null}
          ListEmptyComponent={posts ? <Card><T bold>No posts yet</T><T soft style={{ marginTop: 4 }}>Start the conversation with the button below.</T></Card> : null}
          renderItem={({ item: p }) => {
            const a = people.get(p.author_id);
            return (
              <Pressable onPress={() => router.push({ pathname: '/community-post', params: { id: p.id, course_id: cid } })}>
                <Card style={p.pinned ? { borderColor: C.amber } : null}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                    <Avatar person={a} />
                    <View style={{ flex: 1 }}>
                      <T bold>{a?.full_name || 'Member'}{a?.role === 'instructor' ? '  \u00B7 Tutor' : a?.role === 'admin' ? '  \u00B7 Admin' : ''}</T>
                      <T soft style={{ fontSize: 12 }}>{ago(p.created_at)}</T>
                    </View>
                    {p.kind === 'announcement' && <T style={{ color: C.amber, fontFamily: F.bold, fontSize: 11 }}>ANNOUNCEMENT</T>}
                    {p.kind === 'question' && <T style={{ color: p.resolved ? '#4C8C1F' : C.blue, fontFamily: F.bold, fontSize: 11 }}>{p.resolved ? 'ANSWERED' : 'QUESTION'}</T>}
                  </View>
                  {!!p.title && <T bold style={{ fontSize: 16, marginBottom: 4 }}>{p.title}</T>}
                  <T numberOfLines={3}>{p.body}</T>
                  <View style={{ flexDirection: 'row', marginTop: 10 }}>
                    <Ionicons name="chatbubble-outline" size={16} color={C.soft} /><T soft style={{ marginLeft: 4, marginRight: 14, fontSize: 12 }}>{counts.replies[p.id] || 0}</T>
                    <Ionicons name="heart-outline" size={16} color={C.soft} /><T soft style={{ marginLeft: 4, fontSize: 12 }}>{counts.likes[p.id] || 0}</T>
                  </View>
                </Card>
              </Pressable>
            );
          }} />
        <Pressable onPress={() => setCompose(true)} accessibilityRole="button" accessibilityLabel="New post"
          style={{ position: 'absolute', right: 16, bottom: 20, backgroundColor: C.blue, paddingVertical: 14, paddingHorizontal: 20, borderRadius: 28, flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="create-outline" size={20} color={C.white} /><Text style={{ color: C.white, fontFamily: F.bold, marginLeft: 8 }}>New post</Text>
        </Pressable>
      </View>

      <Modal visible={compose} animationType="slide" onRequestClose={() => setCompose(false)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 48 }} keyboardShouldPersistTaps="handled">
            <H size={22}>New post</H>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginVertical: 12 }}>
              {[['discussion', 'Discussion'], ['question', 'Question'], ...(staff ? [['announcement', 'Announcement']] : [])].map(([k, l]) => <Chip key={k} label={k === form.kind ? `\u2713 ${l}` : l} onPress={() => setForm({ ...form, kind: k })} />)}
            </View>
            {form.kind !== 'discussion' && <TextInput value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} placeholder="Short title" placeholderTextColor="#7C86A3"
              style={{ borderWidth: 1, borderColor: C.stone, backgroundColor: C.white, padding: 12, fontFamily: F.body, fontSize: 15, color: C.ink, marginBottom: 10 }} />}
            <TextInput value={form.body} onChangeText={(v) => setForm({ ...form, body: v })} placeholder="What would you like to say?" placeholderTextColor="#7C86A3" multiline
              style={{ borderWidth: 1, borderColor: C.stone, backgroundColor: C.white, padding: 12, fontFamily: F.body, fontSize: 15, color: C.ink, minHeight: 140, textAlignVertical: 'top' }} />
            {!!err && <T style={{ color: C.red, marginTop: 8 }}>{err}</T>}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <View style={{ flex: 1 }}><Button kind="ghost" title="Cancel" onPress={() => setCompose(false)} /></View>
              <View style={{ flex: 1 }}><Button title={posting ? 'Posting...' : 'Post'} onPress={posting ? undefined : submit} /></View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
