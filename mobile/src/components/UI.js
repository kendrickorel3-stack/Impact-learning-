import { Pressable, Text, View } from 'react-native';
import { C, F } from '../theme';

export const Card = ({ children, style, bg = C.white }) => (
  <View style={[{ backgroundColor: bg, borderWidth: 1, borderColor: C.stone, borderRadius: 3, padding: 14, marginBottom: 10 }, style]}>{children}</View>
);
export const H = ({ children, size = 24, style }) => (
  <Text accessibilityRole="header" style={[{ fontFamily: F.display, fontSize: size, color: C.ink, lineHeight: size * 1.25 }, style]}>{children}</Text>
);
export const T = ({ children, style, soft, bold }) => (
  <Text style={[{ fontFamily: bold ? F.semi : F.body, fontSize: 14, color: soft ? C.soft : C.ink }, style]}>{children}</Text>
);
export const Pill = ({ children, color = C.blue }) => (
  <Text style={{ fontFamily: F.bold, fontSize: 11, letterSpacing: 0.4, color }}>{children}</Text>
);
export function Button({ title, onPress, kind = 'primary', style }) {
  const bg = kind === 'primary' ? C.blue : kind === 'amber' ? C.amber : C.white;
  const fg = kind === 'primary' ? C.white : kind === 'amber' ? C.ink : C.blue;
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={[{ minHeight: 48, borderRadius: 3, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, backgroundColor: bg, borderWidth: 1, borderColor: kind === 'amber' ? C.amber : C.blue }, style]}>
      <Text style={{ fontFamily: F.bold, fontSize: 15, color: fg }}>{title}</Text>
    </Pressable>
  );
}
export const Bar = ({ pct, color = C.blue, track = C.stone }) => (
  <View style={{ height: 6, backgroundColor: track }}><View style={{ height: 6, width: `${pct}%`, backgroundColor: color }} /></View>
);
export const Chip = ({ label, onPress }) => (
  <Pressable onPress={onPress} style={{ borderWidth: 1, borderColor: C.stone, backgroundColor: C.white, borderRadius: 3, paddingVertical: 10, paddingHorizontal: 14, marginRight: 8, marginBottom: 8 }}>
    <Text style={{ fontFamily: F.semi, fontSize: 13, color: C.ink }}>{label}</Text>
  </Pressable>
);
