import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../AuthContext';
import { useNotify } from '../notify';
import { C, F, MARK } from '../theme';

export default function AppHeader() {
  const { top } = useSafeAreaInsets();
  const router = useRouter();
  const { firstName } = useAuth();
  const { unread } = useNotify();
  const open = (path, title) => router.push({ pathname: '/web', params: { path, title } });
  return (
    <View style={{ paddingTop: top, backgroundColor: C.white, borderBottomWidth: 1, borderBottomColor: C.stone }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 8 }}>
        <Pressable accessibilityLabel="IMPACT Learning World, home" onPress={() => router.replace('/')} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ width: 26, flexDirection: 'row', flexWrap: 'wrap', gap: 2, marginRight: 9 }}>
            {MARK.map((c) => <View key={c} style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: c }} />)}
          </View>
          <View>
            <Text style={{ fontFamily: F.black, fontSize: 20, color: C.logo, letterSpacing: -1, lineHeight: 22 }}>IMPACT</Text>
            <Text style={{ fontFamily: F.bold, fontSize: 10, color: C.red }}>Learning World</Text>
          </View>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Pressable accessibilityRole="button" accessibilityLabel={unread ? `Notifications, ${unread} new` : 'Notifications'} onPress={() => router.push('/notifications')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={unread ? 'notifications' : 'notifications-outline'} size={22} color={C.ink} />
            {unread > 0 && (
              <View style={{ position: 'absolute', top: 5, right: 4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: C.white }}>
                <Text style={{ color: C.white, fontFamily: F.bold, fontSize: 10 }}>{unread > 9 ? '9+' : unread}</Text>
              </View>
            )}
          </Pressable>
          <Pressable accessibilityLabel="My account" onPress={() => open('/profile.html', 'Profile')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: C.white, fontFamily: F.bold, fontSize: 14 }}>{(firstName || 'A')[0].toUpperCase()}</Text>
            </View>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
