import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Linking, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NetInfo from '@react-native-community/netinfo';
import { WebView } from 'react-native-webview';
import { supabase } from '../supabase';
import { PLAY, SITE } from '../config';
import { Button } from './UI';
import { C, F } from '../theme';

const ALLOWED = PLAY ? ['impactlearningworld.com'] : ['impactlearningworld.com', 'flutterwave.com'];
const allowed = (url) => { try { const h = new URL(url).hostname; return ALLOWED.some((d) => h === d || h.endsWith('.' + d)); } catch { return false; } };
const host = (url) => { try { return new URL(url).hostname; } catch { return ''; } };

// Checkout is hosted: the site hands us a Flutterwave link and the
// learner pays there. A card payment then leaves Flutterwave for the
// issuing bank's own 3-D Secure page, and those hosts differ per bank
// -- they can never be listed in advance. So once checkout starts the
// webview stops filtering, and resumes when we land back on our own
// return page. Anything that is not payment is still pushed out to
// the system browser exactly as before.
const PAY_HOST = /(^|\.)flutterwave\.com$/;
const PAY_DONE = '/payment-return';
const DELETED = /\/delete-account(\.html)?\?done=1/;   // the site's "account deleted" page
const Spinner = () => (
  <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: C.paper }}>
    <ActivityIndicator color={C.blue} />
  </View>
);

// Shows a website page inside the app. "?app=1" hides the site header/footer and the
// "#at=...&rt=..." hash signs the learner in with the app's session.
export default function WebPage({ path }) {
  const [uri, setUri] = useState(null);
  const [failed, setFailed] = useState(false);
  const [online, setOnline] = useState(true);
  const [run, setRun] = useState(0);
  const ref = useRef(null);
  const canGoBack = useRef(false);
  const paying = useRef(false);   // true while the learner is inside checkout
  const gone = useRef(false);

  // The account no longer exists, so sign this phone out too.
  function watchDeletion(url) {
    if (gone.current || !DELETED.test(url || '')) return;
    gone.current = true;
    Alert.alert('Account deleted', 'Your account and learning records have been removed.');
    supabase.auth.signOut({ scope: 'local' });
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const s = data.session; if (!s) return;
      const sep = path.includes('?') ? '&' : '?';
      setUri(`${SITE}${path}${sep}app=1${PLAY ? '&store=play' : ''}#at=${encodeURIComponent(s.access_token)}&rt=${encodeURIComponent(s.refresh_token)}`);
    });
  }, [path, run]);

  useEffect(() => NetInfo.addEventListener((s) => setOnline(s.isConnected !== false && s.isInternetReachable !== false)), []);
  useEffect(() => { if (online && failed) { setFailed(false); setRun((r) => r + 1); } }, [online]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack.current && ref.current) { ref.current.goBack(); return true; }
      return false;
    });
    return () => sub.remove();
  }, []);

  if (failed || (!online && !uri)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: C.paper }}>
        <Ionicons name="cloud-offline-outline" size={48} color={C.stone} />
        <Text style={{ fontFamily: F.display, fontSize: 22, color: C.ink, marginTop: 12 }}>No connection</Text>
        <Text style={{ fontFamily: F.body, fontSize: 14, color: C.soft, textAlign: 'center', marginVertical: 8 }}>
          This page needs the internet. It will reload by itself when you are back online.
        </Text>
        <Button title="Try again" onPress={() => { setFailed(false); setUri(null); setRun((r) => r + 1); }} style={{ alignSelf: 'stretch', marginTop: 8 }} />
      </View>
    );
  }
  if (!uri) return <Spinner />;
  return (
    <View style={{ flex: 1 }}>
      {!online && <View style={{ backgroundColor: C.amber, padding: 6 }}><Text style={{ fontFamily: F.semi, fontSize: 12, color: C.ink, textAlign: 'center' }}>You are offline</Text></View>}
      <WebView ref={ref} key={run} source={{ uri }} style={{ flex: 1, backgroundColor: C.paper }} startInLoadingState domStorageEnabled
        renderLoading={Spinner}
        onNavigationStateChange={(n) => { canGoBack.current = n.canGoBack; watchDeletion(n.url); }}
        onError={() => setFailed(true)}
        onHttpError={(e) => { if (e.nativeEvent.statusCode >= 500) setFailed(true); }}
        onShouldStartLoadWithRequest={(r) => {
          const url = r.url || '';
          if (url.startsWith('about:')) return true;
          if (PAY_HOST.test(host(url))) { if (PLAY) return false; paying.current = true; }
          if (paying.current && url.includes(PAY_DONE)) paying.current = false;
          if (paying.current || allowed(url)) return true;
          Linking.openURL(url);
          return false;
        }} />
    </View>
  );
}
