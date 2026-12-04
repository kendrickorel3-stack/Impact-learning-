import React from 'react';
import { Platform, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from './supabase';
import { Button } from './components/UI';
import { C, F } from './theme';

let screen = '';
export const setScreen = (s) => { screen = s; };
const recent = new Map();

// Saves a crash report to the app_errors table (admins can read it). Never throws.
export async function logError(error, extra = '') {
  try {
    const message = String(error?.message || error || 'Unknown error').slice(0, 580);
    const last = recent.get(message);
    if (last && Date.now() - last < 60000) return;
    recent.set(message, Date.now());
    const { data } = await supabase.auth.getSession();
    await supabase.from('app_errors').insert({
      learner_id: data.session?.user?.id ?? null, message, stack: String(error?.stack || extra || '').slice(0, 3900),
      screen: screen.slice(0, 110), app_version: String(Constants.expoConfig?.version || ''), platform: Platform.OS,
    });
  } catch (e) { /* ignore: reporting must never crash the app */ }
}

export function installGlobalHandler() {
  const eu = globalThis.ErrorUtils;
  if (!eu || globalThis.__impactErrors) return;
  globalThis.__impactErrors = true;
  const previous = eu.getGlobalHandler && eu.getGlobalHandler();
  eu.setGlobalHandler((e, fatal) => { logError(e, fatal ? 'fatal' : 'error'); if (previous) previous(e, fatal); });
}

export class ErrorBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error, info) { logError(error, info?.componentStack); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: C.paper }}>
        <Text style={{ fontFamily: F.display, fontSize: 24, color: C.ink }}>Something went wrong</Text>
        <Text style={{ fontFamily: F.body, fontSize: 14, color: C.soft, marginVertical: 10 }}>We have been told about it and will fix it. Please try again.</Text>
        <Button title="Try again" onPress={() => this.setState({ failed: false })} />
      </View>
    );
  }
}
