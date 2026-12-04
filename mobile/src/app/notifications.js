import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useNotify } from '../notify';
import { Card, H, T } from '../components/UI';
import { C, F } from '../theme';

const KIND = {
  live: ['videocam-outline', C.red],
  access: ['time-outline', C.amber],
  grade: ['ribbon-outline', '#4C8C1F'],
  announcement: ['megaphone-outline', C.blue],
};

export default function Notifications() {
  const router = useRouter();
  const { items, seen, markAllSeen, refresh } = useNotify();
  const fresh = useRef(new Set());
  const [refreshing, setRefreshing] = useState(false);

  // Remember which items were new when the screen opened, then mark everything as seen.
  items.forEach((i) => { if (!seen.has(i.id)) fresh.current.add(i.id); });
  useEffect(() => { markAllSeen(); }, [items]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (i) => {
    if (i.tab) router.push(i.tab);
    else if (i.path) router.push({ pathname: '/web', params: { path: i.path, title: i.pathTitle || 'IMPACT' } });
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Notifications', headerTintColor: C.ink, headerStyle: { backgroundColor: C.white } }} />
      <FlatList data={items} keyExtractor={(i) => i.id} contentContainerStyle={{ padding: 16, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} colors={[C.blue]} />}
        ListEmptyComponent={
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 }}>
            <Ionicons name="notifications-off-outline" size={44} color={C.stone} />
            <H size={20} style={{ marginTop: 12 }}>You are all caught up</H>
            <T soft style={{ marginTop: 4, textAlign: 'center' }}>Live classes, grades, access reminders and announcements will show here.</T>
          </View>}
        renderItem={({ item: i }) => {
          const [icon, col] = KIND[i.kind] || KIND.announcement;
          const isNew = fresh.current.has(i.id);
          return (
            <Pressable onPress={() => go(i)} accessibilityRole="button">
              <Card style={{ flexDirection: 'row', borderLeftWidth: 3, borderLeftColor: col }}>
                <Ionicons name={icon} size={22} color={col} style={{ marginRight: 12, marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={{ flex: 1, fontFamily: isNew ? F.bold : F.semi, fontSize: 15, color: C.ink }}>{i.title}</Text>
                    {isNew && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.blue, marginLeft: 8 }} />}
                  </View>
                  {!!i.body && <T soft style={{ marginTop: 3, fontSize: 13 }}>{i.body}</T>}
                </View>
              </Card>
            </Pressable>
          );
        }} />
    </>
  );
}
