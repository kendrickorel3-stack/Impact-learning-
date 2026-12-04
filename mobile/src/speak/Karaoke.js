import { Text } from 'react-native';
import { C, F } from '../theme';

export const splitWords = (text, language) => (language === 'Chinese' ? [...String(text).replace(/\s+/g, '')] : String(text).trim().split(/\s+/));
export const cleanWord = (w) => String(w).replace(/[.,!?;:\u00AB\u00BB"()]/g, '').trim();

// Which word is being spoken at time t of a clip lasting d seconds (longer words take longer).
export function activeIndex(words, t, d) {
  if (!d || t <= 0) return -1;
  const ws = words.map((w) => Math.max(2, w.length + 1));
  const total = ws.reduce((a, b) => a + b, 0);
  const pos = Math.min(t / d, 0.999) * total;
  let acc = 0;
  for (let i = 0; i < ws.length; i++) { if (pos < acc + ws[i]) return i; acc += ws[i]; }
  return words.length - 1;
}

const STATUS = { correct: '#4C8C1F', close: '#C26A00', missed: C.red };

// statuses: optional array of 'correct' | 'close' | 'missed' | 'skip' | null (null = not graded yet)
export default function Karaoke({ words, active = -1, statuses, size = 26, onWordPress }) {
  return (
    <Text style={{ fontFamily: F.display, fontSize: size, lineHeight: size * 1.6, color: C.ink }}>
      {words.map((w, i) => {
        const s = statuses ? statuses[i] : null;
        const isActive = i === active;
        const sung = active >= 0 && i < active;
        const color = isActive ? C.blue : s && STATUS[s] ? STATUS[s] : active >= 0 && !sung ? '#8A93AD' : C.ink;
        return (
          <Text key={i} onPress={onWordPress ? () => onWordPress(w) : undefined}
            style={{ color, textDecorationLine: isActive || s === 'missed' || s === 'close' ? 'underline' : 'none', textDecorationColor: isActive ? C.amber : color }}>
            {w}{i < words.length - 1 ? ' ' : ''}
          </Text>
        );
      })}
    </Text>
  );
}
