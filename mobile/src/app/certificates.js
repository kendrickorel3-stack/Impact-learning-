import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Stack, useFocusEffect } from 'expo-router';
import { supabase } from '../supabase';
import { useAuth } from '../AuthContext';
import { Button, Card, H, T } from '../components/UI';
import { C, F, MARK } from '../theme';

const dateOf = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function pdfHtml(c, name) {
  const sq = MARK.map((m) => `<i style="display:inline-block;width:26px;height:26px;margin:2px;background:${m};border-radius:3px"></i>`).join('');
  return `<html><body style="margin:0;font-family:Georgia,serif;color:#0F1B3C">
  <div style="margin:24px;border:6px double #1855D6;padding:36px 40px;text-align:center;height:470px">
    <div style="width:64px;margin:0 auto 6px;line-height:0">${sq}</div>
    <div style="font:900 30px Arial Black,Arial,sans-serif;color:#1F5FA3;letter-spacing:-1px">IMPACT</div>
    <div style="font:700 13px Arial,sans-serif;color:#B80F0A;margin-bottom:22px">Learning World</div>
    <div style="font-size:34px;margin-bottom:10px">Certificate of Completion</div>
    <div style="font-size:15px;color:#4A5578">This certifies that</div>
    <div style="font-size:36px;margin:12px 0;color:#1855D6">${esc(name)}</div>
    <div style="font-size:15px;color:#4A5578">has successfully completed</div>
    <div style="font-size:26px;margin:12px 0">${esc(c.title)}</div>
    <div style="font-size:14px;margin-top:26px">Issued on ${dateOf(c.issued_at)}</div>
    <div style="font:12px Arial,sans-serif;color:#4A5578;margin-top:6px">Certificate no. ${esc(c.certificate_number)}</div>
  </div></body></html>`;
}

export default function Certificates() {
  const { session, profile, firstName } = useAuth();
  const [list, setList] = useState(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(null);
  const name = profile?.full_name || profile?.name || firstName || 'Learner';
  const key = `certs_${session?.user?.id}`;

  useFocusEffect(useCallback(() => {
    if (!session) return;
    (async () => {
      try {
        const { data: certs, error } = await supabase.from('certificates').select('id, certificate_number, issued_at, course_id').eq('learner_id', session.user.id).order('issued_at', { ascending: false });
        if (error) throw error;
        const ids = [...new Set((certs || []).map((c) => c.course_id))];
        const { data: cs } = ids.length ? await supabase.from('courses').select('id, title').in('id', ids) : { data: [] };
        const titles = new Map((cs || []).map((c) => [c.id, c.title]));
        const full = (certs || []).map((c) => ({ ...c, title: titles.get(c.course_id) || 'IMPACT course' }));
        setList(full); setOffline(false);
        AsyncStorage.setItem(key, JSON.stringify(full)).catch(() => {});
      } catch (e) {
        const saved = await AsyncStorage.getItem(key).catch(() => null);
        setList(saved ? JSON.parse(saved) : []); setOffline(true);
      }
    })();
  }, [session, key]));

  async function share(c) {
    setBusy(c.id);
    try {
      const { uri } = await Print.printToFileAsync({ html: pdfHtml(c, name), width: 842, height: 595 });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Save or share your certificate', UTI: 'com.adobe.pdf' });
    } catch (e) { /* cancelled */ }
    setBusy(null);
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Certificates', headerTintColor: C.ink, headerStyle: { backgroundColor: C.white } }} />
      {!list ? <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={C.blue} /></View> : (
        <FlatList data={list} keyExtractor={(c) => c.id} contentContainerStyle={{ padding: 16 }}
          ListHeaderComponent={offline ? <Card bg="#FCEBD3" style={{ borderColor: C.amber }}><T style={{ fontSize: 13 }}>You are offline. Showing certificates saved on this phone.</T></Card> : null}
          ListEmptyComponent={<Card><H size={18}>No certificates yet</H><T soft style={{ marginTop: 4 }}>Finish a course to earn one. It will be saved on your phone so you can open it without internet.</T></Card>}
          renderItem={({ item: c }) => (
            <View style={{ backgroundColor: C.white, borderWidth: 3, borderColor: C.blue, padding: 18, marginBottom: 14, alignItems: 'center' }}>
              <View style={{ width: 34, flexDirection: 'row', flexWrap: 'wrap', gap: 2, marginBottom: 6 }}>{MARK.map((m) => <View key={m} style={{ width: 16, height: 16, borderRadius: 2, backgroundColor: m }} />)}</View>
              <Text style={{ fontFamily: F.black, fontSize: 20, color: C.logo, letterSpacing: -1 }}>IMPACT</Text>
              <Text style={{ fontFamily: F.bold, fontSize: 10, color: C.red, marginBottom: 12 }}>Learning World</Text>
              <Text style={{ fontFamily: F.display, fontSize: 20, color: C.ink, textAlign: 'center' }}>Certificate of Completion</Text>
              <T soft style={{ marginTop: 10, fontSize: 12 }}>This certifies that</T>
              <Text style={{ fontFamily: F.display, fontSize: 24, color: C.blue, marginVertical: 6, textAlign: 'center' }}>{name}</Text>
              <T soft style={{ fontSize: 12 }}>has successfully completed</T>
              <Text style={{ fontFamily: F.display, fontSize: 18, color: C.ink, marginVertical: 6, textAlign: 'center' }}>{c.title}</Text>
              <T soft style={{ fontSize: 12, marginTop: 6 }}>Issued {dateOf(c.issued_at)}</T>
              <T soft style={{ fontSize: 11 }}>No. {c.certificate_number}</T>
              <View style={{ alignSelf: 'stretch', marginTop: 14 }}><Button title={busy === c.id ? 'Preparing...' : 'Save or share as PDF'} onPress={() => (busy ? null : share(c))} /></View>
            </View>
          )} />
      )}
    </>
  );
}
