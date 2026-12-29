import { useEffect, useState } from 'react';
import { AppState, Linking, Pressable, Text, View } from 'react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { supabase } from './supabase';
import { Button } from './components/UI';
import { C, F } from './theme';

const cmp = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0) ? -1 : 1; }
  return 0;
};

// Checks for a required app version (app_config table) and for over-the-air updates.
export function useAppStatus() {
  const [blocked, setBlocked] = useState(null);
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    supabase.from('app_config').select('value').eq('key', 'min_app_version').maybeSingle().then(({ data }) => {
      const v = data?.value;
      if (v?.version && cmp(Constants.expoConfig?.version || '0.0.0', v.version) < 0) setBlocked({ message: v.message, url: v.url });
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return undefined;
    let off = false;
    const check = async () => {
      try {
        const r = await Updates.checkForUpdateAsync();
        if (r.isAvailable) { await Updates.fetchUpdateAsync(); if (!off) setUpdateReady(true); }
      } catch (e) { /* offline: try again later */ }
    };
    check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
    return () => { off = true; sub.remove(); };
  }, []);

  return { blocked, updateReady, restart: () => Updates.reloadAsync().catch(() => {}) };
}

export const UpdateBanner = ({ onPress }) => (
  <Pressable onPress={onPress} accessibilityRole="button" style={{ backgroundColor: C.blue, paddingVertical: 10, paddingHorizontal: 16 }}>
    <Text style={{ color: C.white, fontFamily: F.semi, fontSize: 14, textAlign: 'center' }}>An update is ready. Tap to restart and get it.</Text>
  </Pressable>
);

export const BlockedScreen = ({ message, url }) => (
  <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: C.paper }}>
    <Text style={{ fontFamily: F.display, fontSize: 26, color: C.ink }}>Update needed</Text>
    <Text style={{ fontFamily: F.body, fontSize: 15, color: C.soft, marginVertical: 12 }}>{message || 'Please update the IMPACT Learning World app to keep learning.'}</Text>
    {!!url && <Button title="Get the update" onPress={() => Linking.openURL(url)} />}
  </View>
);
