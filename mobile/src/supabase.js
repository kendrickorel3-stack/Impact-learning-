import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config';

// While building, Expo Router loads this file in Node, where there is no window
// and no AsyncStorage. In the real app (and the browser) window exists.
const live = typeof window !== 'undefined';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: live ? AsyncStorage : undefined,
    autoRefreshToken: live,
    persistSession: live,
    detectSessionInUrl: false,
  },
});

if (live) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
