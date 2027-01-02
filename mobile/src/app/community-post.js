import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../supabase';
import { useAuth } from '../AuthContext';
import { Avatar, ago } from './community';
import { Card, T } from '../components/UI';
import ReportSheet from '../components/ReportSheet';
import { askToBlock, canBlock, loadBlocks } from '../blocks';
import { C, F } from '../theme';

export default function CommunityPost() {
  const { id, course_id } = useLocalSearchParams();
  const { session, profile } = useAuth();
  const uid = session?.user?.id;
  const staff = profile?.role === 'admin' || profile?.role === 'instructor';
  const [post, setPost] = useState(undefined);
  const [replies, setReplies] = useState([]);
  const [likes, setLikes] = useState([]);
  const [people, setPeople] = useState(new Map());
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [reporting, setReporting] = useState(null); // { post_id } or { reply_id }
  const router = useRouter();
  const scroll = useRef(null);

  const load = useCallback(async () => {
    const [p, r, l, ppl, blocks] = await Promise.all([
      supabase.from('course_posts').select('*').eq('id', id).maybeSingle(),
      supabase.from('course_replies').select('*').eq('post_id', id).order('created_at', { ascending: true }),
      supabase.from('course_post_likes').select('user_id').eq('post_id', id),
      supabase.rpc('course_people', { cid: course_id }),
      loadBlocks(),
    ]);
    setPost(p.data || null); setReplies((r.data || []).filter((x) => !blocks.has(x.author_id))); setLikes((l.data || []).map((x) => x.user_id));
    setPeople(new Map((ppl.data || []).map((x) => [x.id, x])));
  }, [id, course_id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const liked = likes.includes(uid);
  async function toggleLike() {
    setLikes((cur) => (liked ? cur.filter((x) => x !== uid) : [...cur, uid]));
    if (liked) await supabase.from('course_post_likes').delete().eq('post_id', id).eq('user_id', uid);
    else await supabase.from('course_post_likes').insert({ post_id: id, course_id, user_id: uid });
  }
  async function send() {
    const body = text.trim(); if (!body) return;
    setSending(true);
    const { error } = await supabase.from('course_replies').insert({ post_id: id, course_id, body });
    setSending(false);
    if (!error) { setText(''); await load(); setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 150); }
  }
  async function sendReport(reason) {
    const { error } = await supabase.from('community_reports').insert({ course_id, ...reporting, reason });
    return !error;
  }
  const actions = (author, target, afterBlock) => (author === uid ? null : (
    <View style={{ flexDirection: 'row', gap: 20, marginTop: 10 }}>
      <Pressable onPress={() => setReporting(target)} hitSlop={10} accessibilityRole="button"><Text style={{ fontFamily: F.semi, fontSize: 12, color: C.soft }}>Report</Text></Pressable>
      {canBlock(people.get(author)) && <Pressable onPress={() => askToBlock(author, people.get(author)?.full_name, afterBlock)} hitSlop={10} accessibilityRole="button"><Text style={{ fontFamily: F.semi, fontSize: 12, color: C.soft }}>Block</Text></Pressable>}
    </View>
  ));
  async function markAnswer(rid) { await supabase.rpc('mark_answer', { p_reply: rid }); load(); }

  const header = <Stack.Screen options={{ headerShown: true, title: 'Post', headerTintColor: C.ink, headerStyle: { backgroundColor: C.white } }} />;
  if (post === undefined) return <>{header}<View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={C.blue} /></View></>;
  if (!post) return <>{header}<View style={{ padding: 16 }}><Card><T>This post is no longer available.</T></Card></View></>;
  const a = people.get(post.author_id);
  const canMark = post.kind === 'question' && (post.author_id === uid || staff);

  return (
    <>
      {header}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
              <Avatar person={a} />
              <View style={{ flex: 1 }}><T bold>{a?.full_name || 'Member'}</T><T soft style={{ fontSize: 12 }}>{ago(post.created_at)}</T></View>
            </View>
            {!!post.title && <T bold style={{ fontSize: 18, marginBottom: 6 }}>{post.title}</T>}
            <T style={{ fontSize: 15, lineHeight: 22 }}>{post.body}</T>
            <Pressable onPress={toggleLike} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
              <Ionicons name={liked ? 'heart' : 'heart-outline'} size={20} color={liked ? C.red : C.soft} /><T soft style={{ marginLeft: 6 }}>{likes.length}</T>
            </Pressable>
            {actions(post.author_id, { post_id: post.id }, () => router.back())}
          </Card>
          <T bold style={{ marginVertical: 8 }}>{replies.length} repl{replies.length === 1 ? 'y' : 'ies'}</T>
          {replies.map((r) => {
            const ra = people.get(r.author_id);
            return (
              <Card key={r.id} style={r.is_answer ? { borderColor: '#4C8C1F', borderWidth: 2 } : null}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                  <Avatar person={ra} size={28} />
                  <View style={{ flex: 1 }}><T bold style={{ fontSize: 13 }}>{ra?.full_name || 'Member'}{ra?.role === 'instructor' ? '  \u00B7 Tutor' : ''}</T><T soft style={{ fontSize: 11 }}>{ago(r.created_at)}</T></View>
                  {r.is_answer && <T style={{ color: '#4C8C1F', fontFamily: F.bold, fontSize: 11 }}>BEST ANSWER</T>}
                </View>
                <T>{r.body}</T>
                {canMark && !r.is_answer && <Pressable onPress={() => markAnswer(r.id)} style={{ marginTop: 8 }}><Text style={{ fontFamily: F.bold, fontSize: 13, color: '#4C8C1F' }}>Mark as best answer</Text></Pressable>}
                {actions(r.author_id, { reply_id: r.id }, load)}
              </Card>
            );
          })}
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', padding: 10, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.stone }}>
          <TextInput value={text} onChangeText={setText} placeholder="Write a reply" placeholderTextColor="#7C86A3" multiline
            style={{ flex: 1, maxHeight: 110, borderWidth: 1, borderColor: C.stone, padding: 10, fontFamily: F.body, fontSize: 15, color: C.ink, backgroundColor: C.paper }} />
          <Pressable onPress={sending ? undefined : send} accessibilityRole="button" accessibilityLabel="Send reply" style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center', marginLeft: 8, backgroundColor: C.blue }}>
            <Ionicons name="send" size={20} color={C.white} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      <ReportSheet visible={!!reporting} title={reporting?.post_id ? 'Report this post' : 'Report this reply'} onClose={() => setReporting(null)} send={sendReport} />
    </>
  );
}
