import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { PLAY } from './config';

// Reminders that are scheduled on the phone itself. They work with no internet and no Firebase,
// as long as the app was opened recently enough to know about the class or the access date.
const PREFIX = 'auto-';
const KEY = 'auto_reminder_settings';
const DAY = 86400000;
export const DEFAULTS = { live: true, access: true, practice: true };

export async function getSettings() {
  try { return { ...DEFAULTS, ...JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') }; } catch { return DEFAULTS; }
}
export async function saveSettings(s) { await AsyncStorage.setItem(KEY, JSON.stringify(s)); }

const at = (ms) => ({ type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(ms), channelId: 'default' });

export async function scheduleAuto({ live = [], mine = [], hasSpeak = false }) {
  const perm = await Notifications.getPermissionsAsync();
  if (perm.status !== 'granted') return; // the push setup asks for permission once after login
  const s = await getSettings();

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled.filter((n) => String(n.identifier).startsWith(PREFIX)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));

  const now = Date.now();
  const manual = JSON.parse((await AsyncStorage.getItem('live_reminders').catch(() => null)) || '{}');

  if (s.live) {
    for (const x of live) {
      const t = new Date(x.starts_at).getTime() - 15 * 60000;
      if (manual[x.id] || t <= now || t > now + 30 * DAY) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: `${PREFIX}live-${x.id}`,
        content: { title: 'Live class in 15 minutes', body: x.title || x.course_title, data: { type: 'live' } },
        trigger: at(t),
      });
    }
  }

  if (s.access) {
    for (const m of mine) {
      if (m.expired || m.daysLeft == null) continue;
      for (const before of [3, 1]) {
        const t = now + (m.daysLeft - before) * DAY;
        if (t <= now) continue;
        await Notifications.scheduleNotificationAsync({
          identifier: `${PREFIX}access-${m.course.id}-${before}`,
          content: { title: before === 1 ? 'Access ends tomorrow' : 'Access ends in 3 days', body: PLAY ? m.course.title : `${m.course.title}: renew to keep your classes and books.`, data: { type: 'access' } },
          trigger: at(t),
        });
      }
    }
  }

  if (s.practice && hasSpeak) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${PREFIX}practice`,
      content: { title: 'Time to practise speaking', body: 'Five minutes with your tutor keeps your streak alive.', data: { type: 'speak' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 18, minute: 0, channelId: 'default' },
    });
  }
}
