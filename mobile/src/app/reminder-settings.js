import { useEffect, useState } from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { Stack } from 'expo-router';
import { useNotify } from '../notify';
import { DEFAULTS, getSettings, saveSettings } from '../localReminders';
import { Card, T } from '../components/UI';
import { C } from '../theme';

const ROWS = [
  ['live', 'Live class reminders', '15 minutes before each class'],
  ['access', 'Access ending reminders', '3 days and 1 day before a course ends'],
  ['practice', 'Daily speaking practice', 'A reminder at 6 pm if you have a language course'],
];

export default function ReminderSettings() {
  const [s, setS] = useState(DEFAULTS);
  const { refresh } = useNotify();
  useEffect(() => { getSettings().then(setS); }, []);

  async function flip(k, v) {
    const next = { ...s, [k]: v };
    setS(next);
    await saveSettings(next);
    refresh(); // re-schedules straight away
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Reminders', headerTintColor: C.ink, headerStyle: { backgroundColor: C.white } }} />
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <T soft style={{ marginBottom: 12 }}>These reminders are saved on your phone, so they arrive even without internet. Open the app now and then so they stay up to date.</T>
        {ROWS.map(([k, t, sub]) => (
          <Card key={k} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1, paddingRight: 10 }}><T bold>{t}</T><T soft style={{ fontSize: 12 }}>{sub}</T></View>
            <Switch value={!!s[k]} onValueChange={(v) => flip(k, v)} trackColor={{ true: C.blue, false: C.stone }} thumbColor={C.white} accessibilityLabel={t} />
          </Card>
        ))}
      </ScrollView>
    </>
  );
}
