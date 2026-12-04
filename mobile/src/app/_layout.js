import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Inter_400Regular, Inter_600SemiBold, Inter_700Bold, Inter_900Black } from '@expo-google-fonts/inter';
import { Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { AuthProvider, useAuth } from '../AuthContext';
import { NotifyProvider } from '../notify';
import { usePush } from '../push';
import { BlockedScreen, UpdateBanner, useAppStatus } from '../appStatus';
import { ErrorBoundary, installGlobalHandler, setScreen } from '../errors';
import { C } from '../theme';

installGlobalHandler();

function Gate() {
  const { session } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const { blocked, updateReady, restart } = useAppStatus();
  usePush();

  useEffect(() => { setScreen('/' + segments.join('/')); }, [segments]);
  useEffect(() => {
    if (session === undefined) return;
    const onLogin = segments[0] === 'login';
    if (!session && !onLogin) router.replace('/login');
    else if (session && onLogin) router.replace('/');
  }, [session, segments]);

  if (blocked) return <BlockedScreen message={blocked.message} url={blocked.url} />;
  if (session === undefined) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: C.paper }}><ActivityIndicator color={C.blue} /></View>;
  return (
    <View style={{ flex: 1 }}>
      {updateReady && <UpdateBanner onPress={restart} />}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.paper } }}>
        <Stack.Screen name="web" options={{ headerShown: true, headerTintColor: C.ink, headerStyle: { backgroundColor: C.white } }} />
      </Stack>
    </View>
  );
}

export default function Root() {
  const [loaded] = useFonts({ Inter_400Regular, Inter_600SemiBold, Inter_700Bold, Inter_900Black, Fraunces_700Bold });
  if (!loaded) return null;
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StatusBar style="dark" />
        <NotifyProvider>
          <Gate />
        </NotifyProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
