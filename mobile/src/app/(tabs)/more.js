import { Fragment } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '../../supabase';
import { useAuth } from '../../AuthContext';
import { PLAY } from '../../config';
import { Button, H, T } from '../../components/UI';
import { C, F, R } from '../../theme';

// [title, subtitle, colour, website path, native route]
const GROUPS = [
  ['LEARNING', [
    ['Learning Workspace', 'Write, draw and solve with a pen or finger', C.blue, '/workspace.html'],
    ['Certificates', 'Open offline, save as PDF', C.amber, null, '/certificates'],
    ['Library', 'Course books and workbooks', '#3454D1', '/library.html'],
    ['Course materials', 'Notes and resources', C.teal, '/materials.html'],
    ['Community', 'Discuss with tutors and classmates', '#4C8C1F', null, '/community'],
  ]],
  ['ACCOUNT', [
    ['Reminders', 'Class, access and practice', C.blue, null, '/reminder-settings'],
    ...(PLAY ? [] : [['Payments and receipts', 'Naira and USD', '#A6472E', '/payments.html']]),
  ]],
  ['PRIVACY', [
    ['Privacy policy', 'What we collect and why', '#3454D1', '/privacy'],
    ['Terms of service', 'The rules for using IMPACT', C.teal, '/terms'],
    ['Delete my account', 'Remove your account and records for ever', C.red, '/delete-account'],
  ]],
];

export default function More() {
  const router = useRouter();
  const { session, profile, firstName } = useAuth();
  const go = (p, native, t) => (native ? router.push(native) : router.push({ pathname: '/web', params: { path: p, title: t } }));
  const name = profile?.full_name || profile?.name || firstName || 'Learner';

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 18, paddingBottom: 32 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.white, borderWidth: 1, borderColor: C.stone, borderRadius: R, padding: 16 }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
          <Text style={{ fontFamily: F.bold, fontSize: 22, color: C.white }}>{name[0].toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <H size={21}>{name}</H>
          {!!session?.user?.email && <T soft style={{ fontSize: 13 }} numberOfLines={1}>{session.user.email}</T>}
        </View>
        <Pressable onPress={() => go('/profile.html', null, 'Profile')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Edit profile" style={{ padding: 8 }}>
          <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.blue }}>Edit</Text>
        </Pressable>
      </View>

      {GROUPS.map(([label, items]) => (
        <Fragment key={label}>
          <Text style={{ fontFamily: F.bold, fontSize: 12, letterSpacing: 0.6, color: C.soft, marginTop: 20, marginBottom: 8, marginLeft: 2 }}>{label}</Text>
          <View style={{ backgroundColor: C.white, borderWidth: 1, borderColor: C.stone, borderRadius: R, overflow: 'hidden' }}>
            {items.map(([t, s, col, p, native], i) => (
              <Pressable key={t} onPress={() => go(p, native, t)} accessibilityRole="button"
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: C.stoneSoft, backgroundColor: pressed ? C.paper : C.white })}>
                <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: col, marginRight: 12 }} />
                <View style={{ flex: 1 }}><T bold style={{ fontSize: 15 }}>{t}</T><T soft style={{ fontSize: 12 }}>{s}</T></View>
                <Ionicons name="chevron-forward" size={18} color={C.soft} />
              </Pressable>
            ))}
          </View>
        </Fragment>
      ))}

      <Button kind="danger" title="Sign out" onPress={() => supabase.auth.signOut()} style={{ marginTop: 22 }} />
    </ScrollView>
  );
}
