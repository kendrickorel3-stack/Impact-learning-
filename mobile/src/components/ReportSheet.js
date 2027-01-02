import { useState } from 'react';
import { Alert, Modal, Pressable, TextInput, View } from 'react-native';
import { Button, Chip, H, T } from './UI';
import { C, F, R } from '../theme';

const REASONS = ['Rude or bullying', 'Sexual or violent', 'Wrong or harmful', 'Spam or scam', 'Something else'];

// One report form for community posts and AI replies.
// `send(reason)` does the insert and returns true when it worked.
export default function ReportSheet({ visible, title, onClose, send }) {
  const [pick, setPick] = useState(null);
  const [more, setMore] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => { setPick(null); setMore(''); onClose(); };

  async function submit() {
    setBusy(true);
    const ok = await send([pick, more.trim()].filter(Boolean).join(': ').slice(0, 500));
    setBusy(false);
    if (!ok) { Alert.alert('Not sent', 'Could not send the report. Please try again.'); return; }
    close();
    Alert.alert('Thank you', 'IMPACT will look at it.');
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={close} accessibilityLabel="Close" />
      <View style={{ backgroundColor: C.paper, padding: 20, paddingBottom: 32 }}>
        <H size={20}>{title}</H>
        <T soft style={{ marginVertical: 8 }}>What is wrong with it?</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {REASONS.map((r) => <Chip key={r} label={r} active={pick === r} onPress={() => setPick(r)} />)}
        </View>
        <TextInput value={more} onChangeText={setMore} maxLength={400} placeholder="Tell us more (optional)" placeholderTextColor="#7C86A3"
          style={{ borderWidth: 1, borderColor: C.stone, borderRadius: R, backgroundColor: C.white, padding: 12, fontFamily: F.body, fontSize: 15, color: C.ink, marginVertical: 10 }} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Button kind="ghost" title="Cancel" onPress={close} /></View>
          <View style={{ flex: 1, opacity: pick && !busy ? 1 : 0.5 }}><Button title={busy ? 'Sending...' : 'Send report'} onPress={pick && !busy ? submit : undefined} /></View>
        </View>
      </View>
    </Modal>
  );
}
