import { Stack, useLocalSearchParams } from 'expo-router';
import WebPage from '../components/WebPage';

export default function Web() {
  const { path, title } = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: title || 'IMPACT' }} />
      <WebPage path={String(path || '/')} />
    </>
  );
}
