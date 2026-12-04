import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AppHeader from '../../components/AppHeader';
import { C, F } from '../../theme';

const tab = (title, icon) => ({ title, tabBarIcon: ({ color, size }) => <Ionicons name={icon} size={size} color={color} /> });

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{
      header: () => <AppHeader />,
      sceneStyle: { backgroundColor: C.paper },
      tabBarActiveTintColor: C.blue, tabBarInactiveTintColor: C.soft,
      tabBarStyle: { backgroundColor: C.white, borderTopColor: C.stone, height: 66, paddingBottom: 8, paddingTop: 6 },
      tabBarLabelStyle: { fontFamily: F.semi, fontSize: 12 },
    }}>
      <Tabs.Screen name="index" options={tab('Home', 'home-outline')} />
      <Tabs.Screen name="learn" options={tab('Learn', 'book-outline')} />
      <Tabs.Screen name="speak" options={tab('Speak', 'mic-outline')} />
      <Tabs.Screen name="live" options={tab('Live', 'videocam-outline')} />
      <Tabs.Screen name="more" options={tab('More', 'ellipsis-horizontal')} />
      <Tabs.Screen name="library" options={{ href: null }} />
    </Tabs>
  );
}
