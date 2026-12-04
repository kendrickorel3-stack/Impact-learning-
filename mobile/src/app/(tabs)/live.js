import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Linking, ScrollView, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../../AuthContext';
import { loadLive, fmt } from '../../data';
import { Button, Card, H, Pill, T } from '../../components/UI';
import { C } from '../../theme';

const KEY = 'live_reminders';

// Not in the theme yet; matches the green used for 'live' on the website.
const LIVE_GREEN = '#1F7A5C';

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
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <H size={26}>Live classes</H>
      <T soft style={{ marginBottom: 14 }}>Join from here. Missed a class? Watch the recording.</T>

      {live.length === 0 && upcoming.length === 0 && recorded.length === 0 && (
        <Card><T soft>No live classes scheduled. They will appear here as soon as one is set.</T></Card>
      )}

      {live.map((s) => (
        <Card key={s.id} style={{ padding: 16 }}>
          <Pill color={LIVE_GREEN}>HAPPENING NOW</Pill>
          <T bold style={{ fontSize: 17, marginVertical: 4 }}>{s.title}</T>
          {!!s.course_title && <T soft style={{ fontSize: 12, marginBottom: 12 }}>{s.course_title}</T>}
          <Button title="Join class" onPress={() => Linking.openURL(s.meet_url)} />
        </Card>
      ))}

      {upcoming.map((s) => (
        <Card key={s.id} style={{ padding: 16 }}>
          <Pill color={C.red}>UPCOMING</Pill>
          <T bold style={{ fontSize: 17, marginVertical: 4 }}>{s.title}</T>
          <T soft style={{ fontSize: 12, marginBottom: 12 }}>
            {s.course_title ? s.course_title + ' · ' : ''}{s.scheduled_at ? fmt(s.scheduled_at) : 'Time to be confirmed'}
          </T>
          {/* No join link until the class actually starts — a link
              handed out early is a link shared early. */}
          <T soft style={{ fontSize: 12, marginBottom: 10 }}>The Join button appears here when the class starts.</T>
          <Button kind="ghost" title={rem[s.id] ? 'Reminder set (tap to cancel)' : 'Remind me 15 minutes before'} onPress={() => toggle(s)} />
        </Card>
      ))}

      {recorded.length > 0 && <H size={17} style={{ marginVertical: 10 }}>Recordings</H>}
      {recorded.map((s) => (
        <Card key={s.id}>
          <T bold>{s.title}</T>
          <T soft style={{ fontSize: 12, marginBottom: 10 }}>{s.scheduled_at ? fmt(s.scheduled_at) : ''}</T>
          <Button kind="ghost" title="Watch recording" onPress={() => Linking.openURL(s.recording_url)} />
        </Card>
      ))}
    </ScrollView>
  );
}
