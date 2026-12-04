import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../../AuthContext';
import { loadLive, fmt } from '../../data';
import { Button, Card, DateBlock, H, Pill, SectionHead, T } from '../../components/UI';
import { C, F, R } from '../../theme';

const KEY = 'live_reminders';


export default function Live() {
  const { session } = useAuth();
  const [rows, setRows] = useState(null);
  const [rem, setRem] = useState({});

  useFocusEffect(useCallback(() => {
    if (!session) return;
    // my_live_classes() decides entitlement in the database, so
    // the app no longer has to fetch the user's courses first and
    // pass ids in. One call, and nothing a learner has not paid
    // for can come back.
    loadLive().then(setRows).catch(() => setRows([]));
    AsyncStorage.getItem(KEY).then((v) => setRem(v ? JSON.parse(v) : {})).catch(() => {});
  }, [session]));

  async function toggle(s) {
    const saved = { ...rem };
    if (saved[s.id]) {
      await Notifications.cancelScheduledNotificationAsync(saved[s.id]).catch(() => {});
      delete saved[s.id];
    } else {
      if (!s.scheduled_at) return Alert.alert('No set time yet', 'This class does not have a confirmed time, so a reminder cannot be set.');
      const when = new Date(new Date(s.scheduled_at).getTime() - 15 * 60000);
      if (when <= new Date()) return Alert.alert('Starting very soon', 'This class starts in less than 15 minutes. Join it now.');
      let { status } = await Notifications.getPermissionsAsync();
      if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
      if (status !== 'granted') return Alert.alert('Notifications are off', 'Turn on notifications for IMPACT in your phone settings to get reminders.');
      saved[s.id] = await Notifications.scheduleNotificationAsync({
        content: { title: 'Live class in 15 minutes', body: s.title || s.course_title, data: { type: 'live' } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'default' },
      });
    }
    setRem(saved);
    AsyncStorage.setItem(KEY, JSON.stringify(saved)).catch(() => {});
  }

  if (!rows) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={C.blue} /></View>;

  const live = rows.filter((s) => s.status === 'live');
  const upcoming = rows.filter((s) => s.status === 'scheduled');
  const recorded = rows.filter((s) => s.status === 'ended' && s.recording_url);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 18, paddingBottom: 32 }}>
      <H size={26}>Live classes</H>
      <T soft style={{ marginTop: 2, marginBottom: 14 }}>Join from here. Missed one? Watch the recording.</T>

      {live.length === 0 && upcoming.length === 0 && recorded.length === 0 && (
        <Card><T soft>No live classes scheduled. They will appear here as soon as one is set.</T></Card>
      )}

      {live.map((s) => (
        <Card key={s.id} style={{ padding: 16, borderTopWidth: 3, borderTopColor: C.green }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.green, marginRight: 6 }} />
            <Pill color={C.green}>HAPPENING NOW</Pill>
          </View>
          <T bold style={{ fontSize: 17, marginTop: 6, marginBottom: 2 }}>{s.title}</T>
          {!!s.course_title && <T soft style={{ fontSize: 12, marginBottom: 14 }}>{s.course_title}</T>}
          <Button icon="videocam" title="Join class" onPress={() => Linking.openURL(s.meet_url)} />
        </Card>
      ))}

      {upcoming.length > 0 && <SectionHead title="Upcoming" />}
      {upcoming.map((s) => (
        <Card key={s.id} style={{ flexDirection: 'row' }}>
          {s.scheduled_at ? <DateBlock iso={s.scheduled_at} withTime /> : null}
          <View style={{ flex: 1 }}>
            <T bold style={{ fontSize: 15 }}>{s.title}</T>
            <T soft style={{ fontSize: 12, marginTop: 2, marginBottom: 10 }}>{s.course_title || ''}{s.scheduled_at ? '' : (s.course_title ? ' · ' : '') + 'Time to be confirmed'}</T>
            {/* No join link until the class actually starts: a link handed out early is a link shared early. */}
            <Pressable onPress={() => toggle(s)} accessibilityRole="button"
              style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', minHeight: 40, paddingHorizontal: 12, borderRadius: R, borderWidth: 1, borderColor: rem[s.id] ? C.blueSoft : C.blue, backgroundColor: rem[s.id] ? C.blueSoft : C.white }}>
              <Ionicons name={rem[s.id] ? 'notifications' : 'notifications-outline'} size={14} color={rem[s.id] ? C.blueDeep : C.blue} style={{ marginRight: 6 }} />
              <Text style={{ fontFamily: F.bold, fontSize: 13, color: rem[s.id] ? C.blueDeep : C.blue }}>{rem[s.id] ? 'Reminder set' : 'Remind me 15 min before'}</Text>
            </Pressable>
          </View>
        </Card>
      ))}

      {recorded.length > 0 && <SectionHead title="Recordings" />}
      {recorded.map((s) => (
        <Pressable key={s.id} onPress={() => Linking.openURL(s.recording_url)} accessibilityRole="button" accessibilityLabel={`Watch recording: ${s.title}`}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', padding: 10 }}>
            <View style={{ width: 72, height: 48, borderRadius: R, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
              <Ionicons name="play" size={18} color={C.white} />
            </View>
            <View style={{ flex: 1 }}>
              <T bold>{s.title}</T>
              <T soft style={{ fontSize: 12 }}>{s.scheduled_at ? fmt(s.scheduled_at) : 'Recording'}</T>
            </View>
          </Card>
        </Pressable>
      ))}
    </ScrollView>
  );
}
