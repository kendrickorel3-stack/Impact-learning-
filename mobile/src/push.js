import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { supabase } from './supabase';
import { useAuth } from './AuthContext';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowAlert: true, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

async function register() {
  if (!Device.isDevice) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'IMPACT Learning World', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 250, 250, 250], lightColor: '#1855D6',
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
}

// Registers this phone for notifications after login and opens the right screen when one is tapped.
export function usePush() {
  const { session } = useAuth();
  const router = useRouter();
  const uid = session?.user?.id;

  useEffect(() => { if (uid) register().catch(() => {}); }, [uid]);

  useEffect(() => {
    const open = (r) => {
      const type = r?.notification?.request?.content?.data?.type;
      if (type === 'live') router.push('/live'); else if (type === 'speak') router.push('/speak'); else router.push('/notifications');
    };
    Notifications.getLastNotificationResponseAsync().then((r) => { if (r && uid) open(r); }).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
}
