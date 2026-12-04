import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../supabase';
import { SITE } from '../config';
import { Button } from '../components/UI';
import { C, F, MARK } from '../theme';

function Field({ label, icon, right, labelRight, ...props }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
        <Text style={{ fontFamily: F.semi, fontSize: 13, color: C.ink }}>{label}</Text>
        {labelRight}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.white, borderWidth: 1.5, borderColor: focus ? C.blue : C.stone, borderRadius: 3, minHeight: 52, paddingHorizontal: 12 }}>
        <Ionicons name={icon} size={20} color={focus ? C.blue : C.soft} />
        <TextInput {...props} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          placeholderTextColor="#7C86A3" selectionColor={C.blue}
          style={{ flex: 1, marginLeft: 10, fontFamily: F.body, fontSize: 15, color: C.ink, paddingVertical: 12 }} />
        {right}
      </View>
    </View>
  );
}

const friendly = (m = '') => /invalid login/i.test(m) ? 'Wrong email or password. Please try again.'
  : /already registered|already been registered/i.test(m) ? 'This email already has an account. Try logging in.'
  : /password should be at least/i.test(m) ? 'Use a password with at least 6 characters.' : m;

export default function Login() {
  const [mode, setMode] = useState('login'); // login | register
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { type: 'error' | 'ok', text }
  const isLogin = mode === 'login';

  async function submit() {
    setMsg(null);
    if (!email.trim() || !password) return setMsg({ type: 'error', text: 'Enter your email and password.' });
    if (!isLogin && !name.trim()) return setMsg({ type: 'error', text: 'Enter your full name.' });
    setBusy(true);
    const e = email.trim();
    const res = isLogin
      ? await supabase.auth.signInWithPassword({ email: e, password })
      : await supabase.auth.signUp({ email: e, password, options: { data: { full_name: name.trim() } } });
    setBusy(false);
    if (res.error) setMsg({ type: 'error', text: friendly(res.error.message) });
    else if (!isLogin && !res.data.session) { setMsg({ type: 'ok', text: 'Account created. Open the confirmation link we emailed you, then log in.' }); setMode('login'); }
  }
  async function reset() {
    if (!email.trim()) return setMsg({ type: 'error', text: 'Type your email above, then tap Forgot password.' });
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${SITE}/reset-password.html` });
    setMsg(error ? { type: 'error', text: error.message } : { type: 'ok', text: 'We sent a password reset link to your email.' });
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flexDirection: 'row', height: 6 }}>{MARK.map((c) => <View key={c} style={{ flex: 1, backgroundColor: c }} />)}</View>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 48, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ width: 44, flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginRight: 14 }}>
            {MARK.map((c) => <View key={c} style={{ width: 20, height: 20, borderRadius: 3, backgroundColor: c }} />)}
          </View>
          <View>
            <Text style={{ fontFamily: F.black, fontSize: 36, color: C.logo, letterSpacing: -1.5, lineHeight: 38 }}>IMPACT</Text>
            <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.red }}>Learning Hub</Text>
          </View>
        </View>
        <Text style={{ fontFamily: F.body, fontSize: 14, color: C.soft, marginTop: 14, lineHeight: 20 }}>
          Languages, data, technology, laboratory and agriculture. Learn with live classes, recorded lessons and certificates.
        </Text>

        <View style={{ flexDirection: 'row', backgroundColor: C.stoneSoft, borderRadius: 3, padding: 4, marginTop: 28, marginBottom: 22 }}>
          {[['login', 'Log in'], ['register', 'Create account']].map(([k, l]) => (
            <Pressable key={k} onPress={() => { setMode(k); setMsg(null); }} accessibilityRole="tab" accessibilityState={{ selected: mode === k }}
              style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 2, backgroundColor: mode === k ? C.white : 'transparent' }}>
              <Text style={{ fontFamily: mode === k ? F.bold : F.semi, fontSize: 14, color: mode === k ? C.blue : C.soft }}>{l}</Text>
            </Pressable>
          ))}
        </View>

        {!!msg && (
          <View style={{ flexDirection: 'row', backgroundColor: msg.type === 'error' ? '#FBE9E8' : '#E6F3E8', borderLeftWidth: 3, borderLeftColor: msg.type === 'error' ? C.red : '#4C8C1F', padding: 12, marginBottom: 16 }}>
            <Ionicons name={msg.type === 'error' ? 'alert-circle-outline' : 'checkmark-circle-outline'} size={20} color={msg.type === 'error' ? C.red : '#4C8C1F'} />
            <Text style={{ flex: 1, marginLeft: 8, fontFamily: F.body, fontSize: 13, color: C.ink }}>{msg.text}</Text>
          </View>
        )}

        {!isLogin && <Field label="Full name" icon="person-outline" placeholder="e.g. Ada Okafor" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" textContentType="name" />}
        <Field label="Email" icon="mail-outline" placeholder="you@example.com" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        <Field label="Password" icon="lock-closed-outline" placeholder={isLogin ? 'Your password' : 'At least 6 characters'} value={password} onChangeText={setPassword}
          secureTextEntry={!show} autoCapitalize="none" autoComplete={isLogin ? 'current-password' : 'new-password'} textContentType={isLogin ? 'password' : 'newPassword'}
          labelRight={isLogin ? <Pressable onPress={reset} hitSlop={8}><Text style={{ fontFamily: F.bold, fontSize: 13, color: C.blue }}>Forgot password?</Text></Pressable> : null}
          right={<Pressable onPress={() => setShow(!show)} hitSlop={10} accessibilityLabel={show ? 'Hide password' : 'Show password'}><Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={C.soft} /></Pressable>} />

        <Button title={busy ? 'Please wait...' : isLogin ? 'Log in' : 'Create account'} onPress={busy ? undefined : submit} style={{ marginTop: 6 }} />

        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 20 }}>
          <Text style={{ fontFamily: F.body, fontSize: 14, color: C.soft }}>{isLogin ? 'New here? ' : 'Already have an account? '}</Text>
          <Pressable onPress={() => { setMode(isLogin ? 'register' : 'login'); setMsg(null); }} hitSlop={8}>
            <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.blue }}>{isLogin ? 'Create an account' : 'Log in'}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
