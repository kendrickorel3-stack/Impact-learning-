import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../supabase';
import { Button, Card, H, T } from '../../components/UI';
import { C, F } from '../../theme';

// [title, subtitle, website path, native route]
const ITEMS = [
  ['Community', 'Discussion with tutors and classmates', null, '/community'],
  ['Certificates', 'Open them offline, save as PDF', null, '/certificates'],
  ['Reminders', 'Class, access and practice reminders', null, '/reminder-settings'],
  ['Library', 'Course books and workbooks', '/library.html'],
  ['Payments and receipts', 'Naira and USD', '/payments.html'],
  ['Course materials', 'Notes and resources', '/materials.html'],
  ['Profile', 'Your account details', '/profile.html'],
];

export default function More() {
  const router = useRouter();
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <H size={26} style={{ marginBottom: 14 }}>More</H>
      {ITEMS.map(([t, s, p, native]) => (
        <Pressable key={t} onPress={() => (native ? router.push(native) : router.push({ pathname: '/web', params: { path: p, title: t } }))}>
          <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 56 }}>
            <View><Text style={{ fontFamily: F.semi, fontSize: 15, color: C.ink }}>{t}</Text><T soft style={{ fontSize: 12 }}>{s}</T></View>
            <Text style={{ color: C.soft, fontSize: 18 }}>&rsaquo;</Text>
          </Card>
        </Pressable>
      ))}
      <View style={{ height: 8 }} />
      <Button kind="ghost" title="Sign out" onPress={() => supabase.auth.signOut()} />
    </ScrollView>
  );
}
