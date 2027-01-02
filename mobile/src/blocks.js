import { Alert } from 'react-native';
import { supabase } from './supabase';

// People this member has blocked. Private to them; enforced by row level security.
export async function loadBlocks() {
  const { data } = await supabase.from('user_blocks').select('blocked_id');
  return new Set((data || []).map((b) => b.blocked_id));
}

// Tutors and admins cannot be blocked, or class notices would be lost.
export const canBlock = (person) => !['instructor', 'admin'].includes(person?.role);

export function askToBlock(id, name, onDone) {
  Alert.alert(`Block ${name || 'this person'}?`, 'You will no longer see their posts and replies. They are not told.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Block', style: 'destructive', onPress: async () => {
      const { error } = await supabase.from('user_blocks').insert({ blocked_id: id });
      if (error && error.code !== '23505') { Alert.alert('Not blocked', 'Please try again.'); return; }
      onDone();
    } },
  ]);
}

export async function unblock(uid, id) {
  const { error } = await supabase.from('user_blocks').delete().eq('blocker_id', uid).eq('blocked_id', id);
  if (error) Alert.alert('Not unblocked', 'Please try again.');
  return !error;
}
